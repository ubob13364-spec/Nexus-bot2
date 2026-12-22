const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const ms = require('ms');
const { ModLog, Guild, db } = require('../database/models');
const { errorEmbed, successEmbed, logEmbed } = require('../utils/embeds');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('mute')
    .setDescription('Timeout (mute) a member')
    .addUserOption(o => o.setName('user').setDescription('User to mute').setRequired(true))
    .addStringOption(o => o.setName('duration').setDescription('Duration (e.g. 10m, 1h, 1d)').setRequired(true))
    .addStringOption(o => o.setName('reason').setDescription('Reason').setRequired(false))
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers),

  async execute(interaction) {
    if (!interaction.member.permissions.has(PermissionFlagsBits.ModerateMembers)) {
      return interaction.reply({ embeds: [errorEmbed('Denied', 'You need Moderate Members permission.')], ephemeral: true });
    }
    const user = interaction.options.getUser('user');
    const durationStr = interaction.options.getString('duration');
    const reason = interaction.options.getString('reason') || 'No reason provided';
    const duration = ms(durationStr);
    if (!duration || duration < 1000 || duration > 28 * 24 * 60 * 60 * 1000) {
      return interaction.reply({ embeds: [errorEmbed('Invalid Duration', 'Use formats like `10m`, `1h`, `1d` (max 28 days).')], ephemeral: true });
    }

    const member = await interaction.guild.members.fetch(user.id).catch(() => null);
    if (!member) return interaction.reply({ embeds: [errorEmbed('Error', 'Member not found.')], ephemeral: true });
    if (!member.moderatable) return interaction.reply({ embeds: [errorEmbed('Error', 'I cannot timeout this member.')], ephemeral: true });

    try {
      await member.timeout(duration, reason);
      const expires = new Date(Date.now() + duration).toISOString();
      db.prepare(`INSERT INTO mutes (guild_id, user_id, moderator_id, reason, expires_at, active) VALUES (?, ?, ?, ?, ?, 1)`)
        .run(interaction.guildId, user.id, interaction.user.id, reason, expires);
      ModLog.create({ guild_id: interaction.guildId, action: 'mute', user_id: user.id, moderator_id: interaction.user.id, reason, details: durationStr });

      try {
        await user.send({ embeds: [errorEmbed('Muted', `You were muted in **${interaction.guild.name}** for **${durationStr}**.\nReason: ${reason}`)] });
      } catch {}

      const config = Guild.get(interaction.guildId);
      if (config?.mod_log_channel_id) {
        const ch = interaction.guild.channels.cache.get(config.mod_log_channel_id);
        if (ch) ch.send({ embeds: [logEmbed('Member Muted', `${user} muted for ${durationStr} by ${interaction.user}\nReason: ${reason}`, interaction.user.id)] }).catch(() => {});
      }

      await interaction.reply({ embeds: [successEmbed('Muted', `${user} has been muted for **${durationStr}**.\nReason: ${reason}`)] });
    } catch (e) {
      await interaction.reply({ embeds: [errorEmbed('Error', 'Failed to mute member.')], ephemeral: true });
    }
  }
};

const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { ModLog, Guild, db } = require('../database/models');
const { errorEmbed, successEmbed, logEmbed } = require('../utils/embeds');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('unmute')
    .setDescription('Remove timeout from a member')
    .addUserOption(o => o.setName('user').setDescription('User to unmute').setRequired(true))
    .addStringOption(o => o.setName('reason').setDescription('Reason').setRequired(false))
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers),

  async execute(interaction) {
    if (!interaction.member.permissions.has(PermissionFlagsBits.ModerateMembers)) {
      return interaction.reply({ embeds: [errorEmbed('Denied', 'You need Moderate Members permission.')], ephemeral: true });
    }
    const user = interaction.options.getUser('user');
    const reason = interaction.options.getString('reason') || 'No reason provided';
    const member = await interaction.guild.members.fetch(user.id).catch(() => null);
    if (!member) return interaction.reply({ embeds: [errorEmbed('Error', 'Member not found.')], ephemeral: true });

    try {
      await member.timeout(null, reason);
      db.prepare(`UPDATE mutes SET active = 0 WHERE guild_id = ? AND user_id = ? AND active = 1`).run(interaction.guildId, user.id);
      ModLog.create({ guild_id: interaction.guildId, action: 'unmute', user_id: user.id, moderator_id: interaction.user.id, reason });
      const config = Guild.get(interaction.guildId);
      if (config?.mod_log_channel_id) {
        const ch = interaction.guild.channels.cache.get(config.mod_log_channel_id);
        if (ch) ch.send({ embeds: [logEmbed('Member Unmuted', `${user} unmuted by ${interaction.user}\nReason: ${reason}`, interaction.user.id)] }).catch(() => {});
      }
      await interaction.reply({ embeds: [successEmbed('Unmuted', `${user} has been unmuted.`)] });
    } catch (e) {
      await interaction.reply({ embeds: [errorEmbed('Error', 'Failed to unmute member.')], ephemeral: true });
    }
  }
};

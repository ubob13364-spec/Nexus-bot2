const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { Warning, ModLog, Guild } = require('../database/models');
const { errorEmbed, successEmbed, logEmbed } = require('../utils/embeds');
const { isStaff } = require('../utils/permissions');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('warn')
    .setDescription('Warn a member')
    .addUserOption(o => o.setName('user').setDescription('User to warn').setRequired(true))
    .addStringOption(o => o.setName('reason').setDescription('Reason').setRequired(true)),

  async execute(interaction) {
    if (!isStaff(interaction.member, interaction.guildId) && !interaction.member.permissions.has(PermissionFlagsBits.ModerateMembers)) {
      return interaction.reply({ embeds: [errorEmbed('Denied', 'You need moderation permissions.')], ephemeral: true });
    }
    const user = interaction.options.getUser('user');
    const reason = interaction.options.getString('reason');
    if (user.bot) return interaction.reply({ embeds: [errorEmbed('Error', 'Cannot warn bots.')], ephemeral: true });

    const id = Warning.create(interaction.guildId, user.id, interaction.user.id, reason);
    const count = Warning.count(interaction.guildId, user.id);
    ModLog.create({ guild_id: interaction.guildId, action: 'warn', user_id: user.id, moderator_id: interaction.user.id, reason });

    try {
      await user.send({ embeds: [errorEmbed('Warning Received', `You were warned in **${interaction.guild.name}**.\n**Reason:** ${reason}\n**Total warnings:** ${count}`)] });
    } catch {}

    const config = Guild.get(interaction.guildId);
    if (config?.mod_log_channel_id) {
      const ch = interaction.guild.channels.cache.get(config.mod_log_channel_id);
      if (ch) ch.send({ embeds: [logEmbed('Member Warned', `${user} warned by ${interaction.user}\nReason: ${reason}\nTotal: ${count}`, interaction.user.id)] }).catch(() => {});
    }

    await interaction.reply({ embeds: [successEmbed('Warned', `${user} has been warned.\nReason: ${reason}\nTotal warnings: **${count}**`)] });
  }
};

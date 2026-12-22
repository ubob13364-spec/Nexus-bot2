const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { ModLog, Guild } = require('../database/models');
const { errorEmbed, successEmbed, logEmbed } = require('../utils/embeds');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('ban')
    .setDescription('Ban a member')
    .addUserOption(o => o.setName('user').setDescription('User to ban').setRequired(true))
    .addStringOption(o => o.setName('reason').setDescription('Reason').setRequired(false))
    .addIntegerOption(o => o.setName('days').setDescription('Days of messages to delete (0-7)').setMinValue(0).setMaxValue(7))
    .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers),

  async execute(interaction) {
    if (!interaction.member.permissions.has(PermissionFlagsBits.BanMembers)) {
      return interaction.reply({ embeds: [errorEmbed('Denied', 'You need Ban Members permission.')], ephemeral: true });
    }
    const user = interaction.options.getUser('user');
    const reason = interaction.options.getString('reason') || 'No reason provided';
    const days = interaction.options.getInteger('days') ?? 0;
    const member = await interaction.guild.members.fetch(user.id).catch(() => null);
    if (member && !member.bannable) {
      return interaction.reply({ embeds: [errorEmbed('Error', 'I cannot ban this member.')], ephemeral: true });
    }

    try {
      await user.send({ embeds: [errorEmbed('Banned', `You were banned from **${interaction.guild.name}**.\nReason: ${reason}`)] }).catch(() => {});
      await interaction.guild.members.ban(user.id, { reason, deleteMessageSeconds: days * 86400 });
      ModLog.create({ guild_id: interaction.guildId, action: 'ban', user_id: user.id, moderator_id: interaction.user.id, reason });
      const config = Guild.get(interaction.guildId);
      if (config?.mod_log_channel_id) {
        const ch = interaction.guild.channels.cache.get(config.mod_log_channel_id);
        if (ch) ch.send({ embeds: [logEmbed('Member Banned', `${user.tag} banned by ${interaction.user.tag}\nReason: ${reason}`, interaction.user.id)] }).catch(() => {});
      }
      await interaction.reply({ embeds: [successEmbed('Banned', `${user.tag} has been banned.\nReason: ${reason}`)] });
    } catch (e) {
      await interaction.reply({ embeds: [errorEmbed('Error', 'Failed to ban member.')], ephemeral: true });
    }
  }
};

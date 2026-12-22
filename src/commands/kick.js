const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { ModLog, Guild } = require('../database/models');
const { errorEmbed, successEmbed, logEmbed } = require('../utils/embeds');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('kick')
    .setDescription('Kick a member')
    .addUserOption(o => o.setName('user').setDescription('User to kick').setRequired(true))
    .addStringOption(o => o.setName('reason').setDescription('Reason').setRequired(false))
    .setDefaultMemberPermissions(PermissionFlagsBits.KickMembers),

  async execute(interaction) {
    if (!interaction.member.permissions.has(PermissionFlagsBits.KickMembers)) {
      return interaction.reply({ embeds: [errorEmbed('Denied', 'You need Kick Members permission.')], ephemeral: true });
    }
    const user = interaction.options.getUser('user');
    const reason = interaction.options.getString('reason') || 'No reason provided';
    const member = await interaction.guild.members.fetch(user.id).catch(() => null);
    if (!member) return interaction.reply({ embeds: [errorEmbed('Error', 'Member not found.')], ephemeral: true });
    if (!member.kickable) return interaction.reply({ embeds: [errorEmbed('Error', 'I cannot kick this member.')], ephemeral: true });

    try {
      await user.send({ embeds: [errorEmbed('Kicked', `You were kicked from **${interaction.guild.name}**.\nReason: ${reason}`)] }).catch(() => {});
      await member.kick(reason);
      ModLog.create({ guild_id: interaction.guildId, action: 'kick', user_id: user.id, moderator_id: interaction.user.id, reason });
      const config = Guild.get(interaction.guildId);
      if (config?.mod_log_channel_id) {
        const ch = interaction.guild.channels.cache.get(config.mod_log_channel_id);
        if (ch) ch.send({ embeds: [logEmbed('Member Kicked', `${user.tag} kicked by ${interaction.user.tag}\nReason: ${reason}`, interaction.user.id)] }).catch(() => {});
      }
      await interaction.reply({ embeds: [successEmbed('Kicked', `${user.tag} has been kicked.\nReason: ${reason}`)] });
    } catch (e) {
      await interaction.reply({ embeds: [errorEmbed('Error', 'Failed to kick member.')], ephemeral: true });
    }
  }
};

const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { Ticket, TicketLog, StaffActivity } = require('../database/models');
const { isStaff } = require('../utils/permissions');
const { errorEmbed, successEmbed } = require('../utils/embeds');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('add')
    .setDescription('Add a user to the current ticket')
    .addUserOption(opt => opt.setName('user').setDescription('User to add').setRequired(true)),

  async execute(interaction) {
    if (!isStaff(interaction.member, interaction.guildId)) {
      return interaction.reply({ embeds: [errorEmbed('Permission Denied', 'Only staff can add users.')], ephemeral: true });
    }
    const ticket = Ticket.getByChannel(interaction.channelId);
    if (!ticket) {
      return interaction.reply({ embeds: [errorEmbed('Not a Ticket', 'This command can only be used in a ticket channel.')], ephemeral: true });
    }
    const user = interaction.options.getUser('user');
    try {
      await interaction.channel.permissionOverwrites.edit(user.id, {
        ViewChannel: true,
        SendMessages: true,
        ReadMessageHistory: true,
        AttachFiles: true
      });
      TicketLog.create({ ticket_id: ticket.id, guild_id: ticket.guild_id, action: 'user_added', actor_id: interaction.user.id, details: user.id });
      StaffActivity.log(ticket.guild_id, interaction.user.id, 'add_user', ticket.id);
      await interaction.reply({ embeds: [successEmbed('User Added', `${user} has been added to this ticket.`)] });
    } catch (e) {
      await interaction.reply({ embeds: [errorEmbed('Error', 'Failed to add user.')], ephemeral: true });
    }
  }
};

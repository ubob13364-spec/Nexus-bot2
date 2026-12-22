const { SlashCommandBuilder } = require('discord.js');
const { Ticket } = require('../database/models');
const { closeTicket } = require('../utils/ticketManager');
const { isStaff } = require('../utils/permissions');
const { errorEmbed } = require('../utils/embeds');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('close')
    .setDescription('Close the current ticket')
    .addStringOption(opt => opt.setName('reason').setDescription('Reason for closing').setRequired(false)),

  async execute(interaction) {
    const ticket = Ticket.getByChannel(interaction.channelId);
    if (!ticket) {
      return interaction.reply({ embeds: [errorEmbed('Not a Ticket', 'This command can only be used in a ticket channel.')], ephemeral: true });
    }
    if (!isStaff(interaction.member, interaction.guildId) && ticket.user_id !== interaction.user.id) {
      return interaction.reply({ embeds: [errorEmbed('Permission Denied', 'You cannot close this ticket.')], ephemeral: true });
    }
    const reason = interaction.options.getString('reason') || 'No reason provided';
    await closeTicket(interaction, ticket.id, reason);
  }
};

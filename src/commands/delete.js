const { SlashCommandBuilder } = require('discord.js');
const { Ticket } = require('../database/models');
const { deleteTicket } = require('../utils/ticketManager');
const { isStaff } = require('../utils/permissions');
const { errorEmbed } = require('../utils/embeds');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('delete')
    .setDescription('Delete the current ticket channel'),

  async execute(interaction) {
    if (!isStaff(interaction.member, interaction.guildId)) {
      return interaction.reply({ embeds: [errorEmbed('Permission Denied', 'Only staff can delete tickets.')], ephemeral: true });
    }
    const ticket = Ticket.getByChannel(interaction.channelId);
    if (!ticket) {
      return interaction.reply({ embeds: [errorEmbed('Not a Ticket', 'This command can only be used in a ticket channel.')], ephemeral: true });
    }
    await deleteTicket(interaction, ticket.id);
  }
};

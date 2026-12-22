const { SlashCommandBuilder } = require('discord.js');
const { Ticket } = require('../database/models');
const { infoEmbed, errorEmbed } = require('../utils/embeds');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('mytickets')
    .setDescription('View your open tickets'),

  async execute(interaction) {
    const tickets = Ticket.getOpenByUser(interaction.guildId, interaction.user.id);
    if (tickets.length === 0) {
      return interaction.reply({ embeds: [infoEmbed('No Open Tickets', 'You have no open tickets in this server.')], ephemeral: true });
    }
    const list = tickets.map(t => `**#${t.id}** — ${t.subject || 'Ticket'} • Status: \`${t.status}\` • Priority: \`${t.priority}\` • <#${t.channel_id}>`).join('\n');
    await interaction.reply({
      embeds: [infoEmbed('Your Open Tickets', list)],
      ephemeral: true
    });
  }
};

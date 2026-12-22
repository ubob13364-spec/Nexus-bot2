const { SlashCommandBuilder } = require('discord.js');
const { Ticket, TicketLog, StaffActivity } = require('../database/models');
const { isStaff } = require('../utils/permissions');
const { errorEmbed, successEmbed } = require('../utils/embeds');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('rename')
    .setDescription('Rename the current ticket channel')
    .addStringOption(opt => opt.setName('name').setDescription('New channel name').setRequired(true)),

  async execute(interaction) {
    if (!isStaff(interaction.member, interaction.guildId)) {
      return interaction.reply({ embeds: [errorEmbed('Permission Denied', 'Only staff can rename tickets.')], ephemeral: true });
    }
    const ticket = Ticket.getByChannel(interaction.channelId);
    if (!ticket) {
      return interaction.reply({ embeds: [errorEmbed('Not a Ticket', 'This command can only be used in a ticket channel.')], ephemeral: true });
    }
    const newName = interaction.options.getString('name').toLowerCase().replace(/[^a-z0-9-]/g, '-').slice(0, 100);
    try {
      await interaction.channel.setName(newName);
      TicketLog.create({ ticket_id: ticket.id, guild_id: ticket.guild_id, action: 'renamed', actor_id: interaction.user.id, details: newName });
      StaffActivity.log(ticket.guild_id, interaction.user.id, 'rename', ticket.id);
      await interaction.reply({ embeds: [successEmbed('Renamed', `Channel renamed to **${newName}**.`)] });
    } catch (e) {
      await interaction.reply({ embeds: [errorEmbed('Error', 'Failed to rename channel. Check permissions.')], ephemeral: true });
    }
  }
};

const { SlashCommandBuilder } = require('discord.js');
const { Ticket, TicketNote, TicketLog, StaffActivity } = require('../database/models');
const { isStaff } = require('../utils/permissions');
const { errorEmbed, successEmbed, infoEmbed } = require('../utils/embeds');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('note')
    .setDescription('Add a staff-only note to the ticket')
    .addStringOption(opt => opt.setName('content').setDescription('Note content').setRequired(true)),

  async execute(interaction) {
    if (!isStaff(interaction.member, interaction.guildId)) {
      return interaction.reply({ embeds: [errorEmbed('Permission Denied', 'Only staff can add notes.')], ephemeral: true });
    }
    const ticket = Ticket.getByChannel(interaction.channelId);
    if (!ticket) {
      return interaction.reply({ embeds: [errorEmbed('Not a Ticket', 'This command can only be used in a ticket channel.')], ephemeral: true });
    }
    const content = interaction.options.getString('content');
    TicketNote.create(ticket.id, interaction.user.id, content, true);
    TicketLog.create({ ticket_id: ticket.id, guild_id: ticket.guild_id, action: 'note_added', actor_id: interaction.user.id });
    StaffActivity.log(ticket.guild_id, interaction.user.id, 'note', ticket.id);

    await interaction.reply({
      embeds: [infoEmbed('Staff Note Added', `**Note by ${interaction.user.tag}:**\n${content}`)],
      ephemeral: false // visible in channel but marked as staff note
    });
  }
};

const { SlashCommandBuilder } = require('discord.js');
const { Ticket, TicketLog, StaffActivity } = require('../database/models');
const { isStaff } = require('../utils/permissions');
const { errorEmbed, successEmbed } = require('../utils/embeds');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('priority')
    .setDescription('Set ticket priority')
    .addStringOption(opt =>
      opt.setName('level')
        .setDescription('Priority level')
        .setRequired(true)
        .addChoices(
          { name: 'Low', value: 'Low' },
          { name: 'Medium', value: 'Medium' },
          { name: 'High', value: 'High' },
          { name: 'Urgent', value: 'Urgent' }
        )
    ),

  async execute(interaction) {
    if (!isStaff(interaction.member, interaction.guildId)) {
      return interaction.reply({ embeds: [errorEmbed('Permission Denied', 'Only staff can set priority.')], ephemeral: true });
    }
    const ticket = Ticket.getByChannel(interaction.channelId);
    if (!ticket) {
      return interaction.reply({ embeds: [errorEmbed('Not a Ticket', 'This command can only be used in a ticket channel.')], ephemeral: true });
    }
    const level = interaction.options.getString('level');
    Ticket.update(ticket.id, { priority: level });
    TicketLog.create({ ticket_id: ticket.id, guild_id: ticket.guild_id, action: 'priority_changed', actor_id: interaction.user.id, details: level });
    StaffActivity.log(ticket.guild_id, interaction.user.id, 'priority', ticket.id);
    const { sendWebhookAlert } = require('../utils/webhook');
    const updated = Ticket.get(ticket.id);
    sendWebhookAlert(ticket.guild_id, 'priority', {
      ticket: updated,
      actorId: interaction.user.id,
      channelId: interaction.channelId,
      channelName: interaction.channel?.name,
      guildName: interaction.guild?.name,
      details: `New priority: ${level}`
    }).catch(() => {});
    await interaction.reply({ embeds: [successEmbed('Priority Updated', `Ticket priority set to **${level}**.`)] });
  }
};

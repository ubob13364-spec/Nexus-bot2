const { SlashCommandBuilder } = require('discord.js');
const { Ticket, TicketLog, StaffActivity } = require('../database/models');
const { isStaff } = require('../utils/permissions');
const { errorEmbed, successEmbed } = require('../utils/embeds');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('unclaim')
    .setDescription('Unclaim the current ticket'),

  async execute(interaction) {
    if (!isStaff(interaction.member, interaction.guildId)) {
      return interaction.reply({ embeds: [errorEmbed('Permission Denied', 'Only staff can unclaim tickets.')], ephemeral: true });
    }
    const ticket = Ticket.getByChannel(interaction.channelId);
    if (!ticket) {
      return interaction.reply({ embeds: [errorEmbed('Not a Ticket', 'This command can only be used in a ticket channel.')], ephemeral: true });
    }
    if (!ticket.claimed_by) {
      return interaction.reply({ embeds: [errorEmbed('Not Claimed', 'This ticket is not claimed.')], ephemeral: true });
    }
    if (ticket.claimed_by !== interaction.user.id && !interaction.member.permissions.has('Administrator')) {
      return interaction.reply({ embeds: [errorEmbed('Permission Denied', 'You can only unclaim tickets you claimed (unless admin).')], ephemeral: true });
    }

    Ticket.update(ticket.id, { claimed_by: null, claimed_at: null, status: 'open' });
    TicketLog.create({ ticket_id: ticket.id, guild_id: ticket.guild_id, action: 'unclaimed', actor_id: interaction.user.id });
    StaffActivity.log(ticket.guild_id, interaction.user.id, 'unclaim', ticket.id);

    const { sendWebhookAlert } = require('../utils/webhook');
    const updated = Ticket.get(ticket.id);
    sendWebhookAlert(ticket.guild_id, 'unclaimed', {
      ticket: updated,
      actorId: interaction.user.id,
      channelId: interaction.channelId,
      channelName: interaction.channel?.name,
      guildName: interaction.guild?.name
    }).catch(() => {});

    await interaction.reply({ embeds: [successEmbed('Unclaimed', `Ticket #${ticket.id} has been unclaimed.`)] });
  }
};

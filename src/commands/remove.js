const { SlashCommandBuilder } = require('discord.js');
const { Ticket, TicketLog, StaffActivity } = require('../database/models');
const { isStaff } = require('../utils/permissions');
const { errorEmbed, successEmbed } = require('../utils/embeds');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('remove')
    .setDescription('Remove a user from the current ticket')
    .addUserOption(opt => opt.setName('user').setDescription('User to remove').setRequired(true)),

  async execute(interaction) {
    if (!isStaff(interaction.member, interaction.guildId)) {
      return interaction.reply({ embeds: [errorEmbed('Permission Denied', 'Only staff can remove users.')], ephemeral: true });
    }
    const ticket = Ticket.getByChannel(interaction.channelId);
    if (!ticket) {
      return interaction.reply({ embeds: [errorEmbed('Not a Ticket', 'This command can only be used in a ticket channel.')], ephemeral: true });
    }
    const user = interaction.options.getUser('user');
    if (user.id === ticket.user_id) {
      return interaction.reply({ embeds: [errorEmbed('Error', 'Cannot remove the ticket opener.')], ephemeral: true });
    }
    try {
      await interaction.channel.permissionOverwrites.delete(user.id);
      TicketLog.create({ ticket_id: ticket.id, guild_id: ticket.guild_id, action: 'user_removed', actor_id: interaction.user.id, details: user.id });
      StaffActivity.log(ticket.guild_id, interaction.user.id, 'remove_user', ticket.id);
      await interaction.reply({ embeds: [successEmbed('User Removed', `${user} has been removed from this ticket.`)] });
    } catch (e) {
      await interaction.reply({ embeds: [errorEmbed('Error', 'Failed to remove user.')], ephemeral: true });
    }
  }
};

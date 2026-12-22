const { SlashCommandBuilder } = require('discord.js');
const { Ticket, TicketLog, StaffActivity } = require('../database/models');
const { isStaff } = require('../utils/permissions');
const { errorEmbed, successEmbed } = require('../utils/embeds');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('transfer')
    .setDescription('Transfer ticket claim to another staff member')
    .addUserOption(opt => opt.setName('user').setDescription('Staff member to transfer to').setRequired(true)),

  async execute(interaction) {
    if (!isStaff(interaction.member, interaction.guildId)) {
      return interaction.reply({ embeds: [errorEmbed('Permission Denied', 'Only staff can transfer tickets.')], ephemeral: true });
    }
    const ticket = Ticket.getByChannel(interaction.channelId);
    if (!ticket) {
      return interaction.reply({ embeds: [errorEmbed('Not a Ticket', 'This command can only be used in a ticket channel.')], ephemeral: true });
    }
    const target = interaction.options.getUser('user');
    const member = await interaction.guild.members.fetch(target.id).catch(() => null);
    if (!member || !isStaff(member, interaction.guildId)) {
      return interaction.reply({ embeds: [errorEmbed('Invalid User', 'Target must be a staff member.')], ephemeral: true });
    }

    Ticket.update(ticket.id, {
      claimed_by: target.id,
      claimed_at: new Date().toISOString(),
      status: 'claimed'
    });
    TicketLog.create({ ticket_id: ticket.id, guild_id: ticket.guild_id, action: 'transferred', actor_id: interaction.user.id, details: target.id });
    StaffActivity.log(ticket.guild_id, interaction.user.id, 'transfer', ticket.id);

    await interaction.reply({ embeds: [successEmbed('Transferred', `Ticket transferred to ${target}.`)] });
  }
};

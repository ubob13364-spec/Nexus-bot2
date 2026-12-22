const { SlashCommandBuilder } = require('discord.js');
const { Ticket, StaffActivity } = require('../database/models');
const { isStaff } = require('../utils/permissions');
const { infoEmbed, errorEmbed } = require('../utils/embeds');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('ticketstats')
    .setDescription('View ticket statistics and staff leaderboard')
    .addIntegerOption(opt => opt.setName('days').setDescription('Days to look back for leaderboard (default 30)').setRequired(false)),

  async execute(interaction) {
    if (!isStaff(interaction.member, interaction.guildId)) {
      return interaction.reply({ embeds: [errorEmbed('Permission Denied', 'Only staff can view stats.')], ephemeral: true });
    }
    const days = interaction.options.getInteger('days') || 30;
    const stats = Ticket.stats(interaction.guildId);
    const leaderboard = StaffActivity.getLeaderboard(interaction.guildId, days);

    let lbText = leaderboard.length === 0
      ? 'No activity recorded yet.'
      : leaderboard.map((row, i) => {
          const medal = i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `\`${i + 1}.\``;
          return `${medal} <@${row.user_id}> — **${row.actions}** actions (Claims: ${row.claims}, Closes: ${row.closes})`;
        }).join('\n');

    const embed = infoEmbed('Nexus Ticket Statistics', null)
      .addFields(
        { name: 'Total Tickets', value: String(stats.total), inline: true },
        { name: 'Open', value: String(stats.open), inline: true },
        { name: 'Closed', value: String(stats.closed), inline: true },
        { name: 'Avg First Response', value: stats.avgResponseMins ? `${Math.round(stats.avgResponseMins)} min` : 'N/A', inline: true },
        { name: `Staff Leaderboard (${days}d)`, value: lbText.slice(0, 1024) }
      );

    await interaction.reply({ embeds: [embed], ephemeral: true });
  }
};

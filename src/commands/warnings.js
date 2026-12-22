const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { Warning } = require('../database/models');
const { errorEmbed, infoEmbed } = require('../utils/embeds');
const { isStaff } = require('../utils/permissions');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('warnings')
    .setDescription('View a member\'s warnings')
    .addUserOption(o => o.setName('user').setDescription('User').setRequired(true))
    .addBooleanOption(o => o.setName('clear').setDescription('Clear all warnings').setRequired(false)),

  async execute(interaction) {
    if (!isStaff(interaction.member, interaction.guildId) && !interaction.member.permissions.has(PermissionFlagsBits.ModerateMembers)) {
      return interaction.reply({ embeds: [errorEmbed('Denied', 'You need moderation permissions.')], ephemeral: true });
    }
    const user = interaction.options.getUser('user');
    const clear = interaction.options.getBoolean('clear');

    if (clear) {
      if (!interaction.member.permissions.has(PermissionFlagsBits.Administrator) && !isStaff(interaction.member, interaction.guildId)) {
        return interaction.reply({ embeds: [errorEmbed('Denied', 'Only staff/admins can clear warnings.')], ephemeral: true });
      }
      Warning.clear(interaction.guildId, user.id);
      return interaction.reply({ embeds: [infoEmbed('Cleared', `All warnings for ${user} have been cleared.`)] });
    }

    const list = Warning.getByUser(interaction.guildId, user.id);
    if (!list.length) {
      return interaction.reply({ embeds: [infoEmbed('No Warnings', `${user} has no warnings.`)], ephemeral: true });
    }
    const text = list.slice(0, 15).map((w, i) => `**${i + 1}.** ${w.reason} — <@${w.moderator_id}> • <t:${Math.floor(new Date(w.created_at).getTime() / 1000)}:R>`).join('\n');
    await interaction.reply({
      embeds: [infoEmbed(`Warnings for ${user.tag}`, `${text}\n\nTotal: **${list.length}**`)],
      ephemeral: true
    });
  }
};

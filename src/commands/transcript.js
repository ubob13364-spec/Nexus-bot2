const { SlashCommandBuilder } = require('discord.js');
const { Ticket } = require('../database/models');
const { isStaff } = require('../utils/permissions');
const { errorEmbed, successEmbed } = require('../utils/embeds');
const { generateTranscript } = require('../utils/transcript');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('transcript')
    .setDescription('Generate a transcript of the current ticket'),

  async execute(interaction) {
    if (!isStaff(interaction.member, interaction.guildId)) {
      return interaction.reply({ embeds: [errorEmbed('Permission Denied', 'Only staff can generate transcripts.')], ephemeral: true });
    }
    const ticket = Ticket.getByChannel(interaction.channelId);
    if (!ticket) {
      return interaction.reply({ embeds: [errorEmbed('Not a Ticket', 'This command can only be used in a ticket channel.')], ephemeral: true });
    }
    await interaction.deferReply({ ephemeral: true });
    try {
      const result = await generateTranscript(interaction.channel, ticket);
      await interaction.editReply({
        embeds: [successEmbed('Transcript Ready', `Transcript for ticket #${ticket.id} generated.`)],
        files: [result.textFile, result.htmlFile]
      });
    } catch (e) {
      console.error(e);
      await interaction.editReply({ embeds: [errorEmbed('Error', 'Failed to generate transcript.')] });
    }
  }
};

const { SlashCommandBuilder } = require('discord.js');
const { isStaff } = require('../utils/permissions');
const { errorEmbed, successEmbed, infoEmbed } = require('../utils/embeds');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('dm')
    .setDescription('Send a direct message to a user')
    .addUserOption(o => o.setName('user').setDescription('User').setRequired(true))
    .addStringOption(o => o.setName('message').setDescription('Message to send').setRequired(true)),

  async execute(interaction) {
    if (!isStaff(interaction.member, interaction.guildId)) {
      return interaction.reply({ embeds: [errorEmbed('Denied', 'Only staff can use this command.')], ephemeral: true });
    }
    const user = interaction.options.getUser('user');
    const message = interaction.options.getString('message');
    try {
      await user.send({
        embeds: [infoEmbed(`Message from ${interaction.guild.name}`, message).setFooter({ text: `Sent by ${interaction.user.tag}` })]
      });
      await interaction.reply({ embeds: [successEmbed('Sent', `DM sent to ${user}.`)], ephemeral: true });
    } catch {
      await interaction.reply({ embeds: [errorEmbed('Failed', 'Could not DM this user (DMs closed).')], ephemeral: true });
    }
  }
};

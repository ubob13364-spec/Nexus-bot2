const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { isStaff } = require('../utils/permissions');
const { errorEmbed, successEmbed, infoEmbed } = require('../utils/embeds');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('announce')
    .setDescription('Send an announcement')
    .addStringOption(o => o.setName('message').setDescription('Announcement text').setRequired(true))
    .addChannelOption(o => o.setName('channel').setDescription('Channel to announce in'))
    .addBooleanOption(o => o.setName('everyone').setDescription('Ping @everyone').setRequired(false)),

  async execute(interaction) {
    if (!isStaff(interaction.member, interaction.guildId) && !interaction.member.permissions.has(PermissionFlagsBits.MentionEveryone)) {
      return interaction.reply({ embeds: [errorEmbed('Denied', 'Insufficient permissions.')], ephemeral: true });
    }
    const message = interaction.options.getString('message');
    const channel = interaction.options.getChannel('channel') || interaction.channel;
    const everyone = interaction.options.getBoolean('everyone') || false;

    await channel.send({
      content: everyone ? '@everyone' : undefined,
      embeds: [infoEmbed('📢 Announcement', message).setFooter({ text: `From ${interaction.user.tag} • Nexus` })]
    });
    await interaction.reply({ embeds: [successEmbed('Sent', `Announcement posted in ${channel}.`)], ephemeral: true });
  }
};

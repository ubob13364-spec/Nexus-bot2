const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const { Poll } = require('../database/models');
const { isStaff } = require('../utils/permissions');
const { errorEmbed, successEmbed, COLORS } = require('../utils/embeds');

const NUMBER_EMOJIS = ['1️⃣', '2️⃣', '3️⃣', '4️⃣', '5️⃣', '6️⃣', '7️⃣', '8️⃣', '9️⃣', '🔟'];

module.exports = {
  data: new SlashCommandBuilder()
    .setName('poll')
    .setDescription('Create a poll')
    .addStringOption(o => o.setName('question').setDescription('Poll question').setRequired(true))
    .addStringOption(o => o.setName('options').setDescription('Options separated by | (e.g. Yes|No|Maybe)').setRequired(true)),

  async execute(interaction) {
    if (!isStaff(interaction.member, interaction.guildId)) {
      return interaction.reply({ embeds: [errorEmbed('Denied', 'Only staff can create polls.')], ephemeral: true });
    }
    const question = interaction.options.getString('question');
    const optionsRaw = interaction.options.getString('options').split('|').map(s => s.trim()).filter(Boolean);
    if (optionsRaw.length < 2 || optionsRaw.length > 10) {
      return interaction.reply({ embeds: [errorEmbed('Invalid', 'Provide 2–10 options separated by |.')], ephemeral: true });
    }

    const description = optionsRaw.map((opt, i) => `${NUMBER_EMOJIS[i]} ${opt}`).join('\n');
    const embed = new EmbedBuilder()
      .setColor(COLORS.nexus)
      .setTitle('📊 Poll')
      .setDescription(`**${question}**\n\n${description}`)
      .setFooter({ text: `Asked by ${interaction.user.tag} • Nexus` })
      .setTimestamp();

    await interaction.reply({ embeds: [successEmbed('Poll Created', 'Poll posted below.')], ephemeral: true });
    const msg = await interaction.channel.send({ embeds: [embed] });
    for (let i = 0; i < optionsRaw.length; i++) {
      await msg.react(NUMBER_EMOJIS[i]).catch(() => {});
    }

    Poll.create({
      guild_id: interaction.guildId,
      channel_id: interaction.channelId,
      message_id: msg.id,
      question,
      options: optionsRaw,
      host_id: interaction.user.id
    });
  }
};

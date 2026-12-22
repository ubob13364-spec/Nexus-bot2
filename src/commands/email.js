const { SlashCommandBuilder, ModalBuilder, TextInputBuilder, TextInputStyle, ActionRowBuilder } = require('discord.js');
const { Ticket, UserEmail } = require('../database/models');
const { isStaff } = require('../utils/permissions');
const { errorEmbed, successEmbed } = require('../utils/embeds');
const { sendTicketEmail } = require('../utils/email');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('email')
    .setDescription('Email related commands')
    .addSubcommand(sub =>
      sub.setName('send')
        .setDescription('Send an email to the ticket user')
        .addStringOption(opt => opt.setName('subject').setDescription('Email subject').setRequired(true))
        .addStringOption(opt => opt.setName('message').setDescription('Email body').setRequired(true))
    )
    .addSubcommand(sub =>
      sub.setName('submit')
        .setDescription('Submit your email address for ticket notifications')
    ),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();

    if (sub === 'submit') {
      const modal = new ModalBuilder()
        .setCustomId('submit_email')
        .setTitle('Submit Email Address');
      modal.addComponents(
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId('email')
            .setLabel('Your Email Address')
            .setStyle(TextInputStyle.Short)
            .setRequired(true)
            .setPlaceholder('you@example.com')
        )
      );
      return interaction.showModal(modal);
    }

    if (sub === 'send') {
      if (!isStaff(interaction.member, interaction.guildId)) {
        return interaction.reply({ embeds: [errorEmbed('Permission Denied', 'Only staff can send emails.')], ephemeral: true });
      }
      const ticket = Ticket.getByChannel(interaction.channelId);
      if (!ticket) {
        return interaction.reply({ embeds: [errorEmbed('Not a Ticket', 'This command can only be used in a ticket channel.')], ephemeral: true });
      }
      const record = UserEmail.get(ticket.user_id);
      if (!record || !record.email) {
        return interaction.reply({
          embeds: [errorEmbed('No Email', 'This user has not submitted an email address. Ask them to use `/email submit`.')],
          ephemeral: true
        });
      }
      const subject = interaction.options.getString('subject');
      const message = interaction.options.getString('message');
      try {
        await sendTicketEmail(record.email, subject, `<p>${message.replace(/\n/g, '<br>')}</p><p><em>Regarding Ticket #${ticket.id}</em></p>`, ticket.id, ticket.guild_id, interaction.user.id);
        await interaction.reply({ embeds: [successEmbed('Email Sent', `Email sent to **${record.email}**.`)], ephemeral: true });
      } catch (e) {
        console.error(e);
        await interaction.reply({ embeds: [errorEmbed('Email Failed', e.message || 'Failed to send email. Check SMTP configuration.')], ephemeral: true });
      }
    }
  }
};

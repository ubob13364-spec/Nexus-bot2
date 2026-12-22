const { Ticket, OrderOption, TicketCategory, OrderMenu } = require('../database/models');
const { createTicket, claimTicket, closeTicket, reopenTicket, deleteTicket } = require('../utils/ticketManager');
const { isStaff, isAdmin } = require('../utils/permissions');
const { errorEmbed, successEmbed, infoEmbed } = require('../utils/embeds');
const { ModalBuilder, TextInputBuilder, TextInputStyle, ActionRowBuilder } = require('discord.js');

module.exports = {
  name: 'interactionCreate',
  async execute(interaction, client) {
    try {
      // Slash commands
      if (interaction.isChatInputCommand()) {
        const command = client.commands.get(interaction.commandName);
        if (!command) return;
        await command.execute(interaction, client);
        return;
      }

      // Buttons
      if (interaction.isButton()) {
        const id = interaction.customId;

        // Giveaway enter
        if (id.startsWith('giveaway_enter_')) {
          const giveawayId = parseInt(id.replace('giveaway_enter_', ''));
          const { Giveaway } = require('../database/models');
          const g = Giveaway.get(giveawayId);
          if (!g || g.ended) {
            return interaction.reply({ embeds: [errorEmbed('Ended', 'This giveaway has ended.')], ephemeral: true });
          }
          let entrants = [];
          try { entrants = JSON.parse(g.winner_ids || '[]'); } catch { entrants = []; }
          if (entrants.includes(interaction.user.id)) {
            return interaction.reply({ content: 'You are already entered!', ephemeral: true });
          }
          entrants.push(interaction.user.id);
          Giveaway.update(giveawayId, { winner_ids: JSON.stringify(entrants) });
          return interaction.reply({ content: '🎉 You have entered the giveaway!', ephemeral: true });
        }

        // Open ticket from category button
        if (id.startsWith('ticket_open_')) {
          const categoryId = parseInt(id.replace('ticket_open_', ''));
          const category = TicketCategory.get(categoryId);
          if (!category) {
            return interaction.reply({ embeds: [errorEmbed('Error', 'Category not found.')], ephemeral: true });
          }
          // Check if form fields exist
          let formFields = [];
          try { formFields = JSON.parse(category.form_fields || '[]'); } catch {}
          if (formFields.length > 0) {
            const modal = new ModalBuilder()
              .setCustomId(`ticket_form_${categoryId}`)
              .setTitle(category.name.slice(0, 45));
            for (const field of formFields.slice(0, 5)) {
              const input = new TextInputBuilder()
                .setCustomId(field.id || field.name)
                .setLabel((field.label || field.name).slice(0, 45))
                .setStyle(field.style === 'paragraph' ? TextInputStyle.Paragraph : TextInputStyle.Short)
                .setRequired(field.required !== false)
                .setPlaceholder(field.placeholder || '');
              modal.addComponents(new ActionRowBuilder().addComponents(input));
            }
            return interaction.showModal(modal);
          }
          return createTicket(interaction, categoryId);
        }

        // Claim
        if (id.startsWith('ticket_claim_')) {
          if (!isStaff(interaction.member, interaction.guildId)) {
            return interaction.reply({ embeds: [errorEmbed('Permission Denied', 'Only staff can claim tickets.')], ephemeral: true });
          }
          const ticketId = parseInt(id.replace('ticket_claim_', ''));
          return claimTicket(interaction, ticketId);
        }

        // Close
        if (id.startsWith('ticket_close_')) {
          const ticketId = parseInt(id.replace('ticket_close_', ''));
          const ticket = Ticket.get(ticketId);
          if (!ticket) return interaction.reply({ embeds: [errorEmbed('Error', 'Ticket not found.')], ephemeral: true });
          if (!isStaff(interaction.member, interaction.guildId) && ticket.user_id !== interaction.user.id) {
            return interaction.reply({ embeds: [errorEmbed('Permission Denied', 'You cannot close this ticket.')], ephemeral: true });
          }
          // Simple close modal for reason
          const modal = new ModalBuilder()
            .setCustomId(`ticket_close_modal_${ticketId}`)
            .setTitle('Close Ticket');
          modal.addComponents(
            new ActionRowBuilder().addComponents(
              new TextInputBuilder()
                .setCustomId('reason')
                .setLabel('Reason for closing')
                .setStyle(TextInputStyle.Paragraph)
                .setRequired(false)
                .setPlaceholder('Optional reason...')
            )
          );
          return interaction.showModal(modal);
        }

        // Reopen
        if (id.startsWith('ticket_reopen_')) {
          if (!isStaff(interaction.member, interaction.guildId)) {
            return interaction.reply({ embeds: [errorEmbed('Permission Denied', 'Only staff can reopen tickets.')], ephemeral: true });
          }
          const ticketId = parseInt(id.replace('ticket_reopen_', ''));
          return reopenTicket(interaction, ticketId);
        }

        // Delete
        if (id.startsWith('ticket_delete_')) {
          if (!isAdmin(interaction.member, interaction.guildId) && !isStaff(interaction.member, interaction.guildId)) {
            return interaction.reply({ embeds: [errorEmbed('Permission Denied', 'Only staff can delete tickets.')], ephemeral: true });
          }
          const ticketId = parseInt(id.replace('ticket_delete_', ''));
          return deleteTicket(interaction, ticketId);
        }

        // Priority button
        if (id.startsWith('ticket_priority_')) {
          if (!isStaff(interaction.member, interaction.guildId)) {
            return interaction.reply({ embeds: [errorEmbed('Permission Denied', 'Only staff can change priority.')], ephemeral: true });
          }
          const ticketId = parseInt(id.replace('ticket_priority_', ''));
          const { StringSelectMenuBuilder } = require('discord.js');
          const row = new ActionRowBuilder().addComponents(
            new StringSelectMenuBuilder()
              .setCustomId(`priority_select_${ticketId}`)
              .setPlaceholder('Select priority...')
              .addOptions([
                { label: 'Low', value: 'Low', emoji: '🟢' },
                { label: 'Medium', value: 'Medium', emoji: '🟡' },
                { label: 'High', value: 'High', emoji: '🟠' },
                { label: 'Urgent', value: 'Urgent', emoji: '🔴' }
              ])
          );
          return interaction.reply({ content: 'Select a new priority:', components: [row], ephemeral: true });
        }

        // Transcript
        if (id.startsWith('ticket_transcript_')) {
          if (!isStaff(interaction.member, interaction.guildId)) {
            return interaction.reply({ embeds: [errorEmbed('Permission Denied', 'Only staff can generate transcripts.')], ephemeral: true });
          }
          const ticketId = parseInt(id.replace('ticket_transcript_', ''));
          const ticket = Ticket.get(ticketId);
          if (!ticket) return interaction.reply({ embeds: [errorEmbed('Error', 'Ticket not found.')], ephemeral: true });
          await interaction.deferReply({ ephemeral: true });
          const { generateTranscript } = require('../utils/transcript');
          const result = await generateTranscript(interaction.channel, ticket);
          return interaction.editReply({
            embeds: [successEmbed('Transcript Generated', 'Here is the transcript for this ticket.')],
            files: [result.textFile, result.htmlFile]
          });
        }
      }

      // Select menus
      if (interaction.isStringSelectMenu()) {
        const id = interaction.customId;

        // Category select
        if (id.startsWith('ticket_category_select_')) {
          const categoryId = parseInt(interaction.values[0]);
          const category = TicketCategory.get(categoryId);
          if (!category) {
            return interaction.reply({ embeds: [errorEmbed('Error', 'Category not found.')], ephemeral: true });
          }
          let formFields = [];
          try { formFields = JSON.parse(category.form_fields || '[]'); } catch {}
          if (formFields.length > 0) {
            const modal = new ModalBuilder()
              .setCustomId(`ticket_form_${categoryId}`)
              .setTitle(category.name.slice(0, 45));
            for (const field of formFields.slice(0, 5)) {
              const input = new TextInputBuilder()
                .setCustomId(field.id || field.name)
                .setLabel((field.label || field.name).slice(0, 45))
                .setStyle(field.style === 'paragraph' ? TextInputStyle.Paragraph : TextInputStyle.Short)
                .setRequired(field.required !== false)
                .setPlaceholder(field.placeholder || '');
              modal.addComponents(new ActionRowBuilder().addComponents(input));
            }
            return interaction.showModal(modal);
          }
          return createTicket(interaction, categoryId);
        }

        // Order select
        if (id.startsWith('order_select_')) {
          const optionId = parseInt(interaction.values[0]);
          const option = OrderOption.get(optionId);
          if (!option) {
            return interaction.reply({ embeds: [errorEmbed('Error', 'Order option not found.')], ephemeral: true });
          }
          const menu = OrderMenu.get(option.menu_id);
          // Find linked purchase category or default purchase type
          let categoryId = menu?.category_id || null;
          if (!categoryId) {
            // Look for a purchase category
            const cats = TicketCategory.getByGuild(interaction.guildId);
            const purchase = cats.find(c => c.category_type === 'purchase');
            if (purchase) categoryId = purchase.id;
          }
          return createTicket(interaction, categoryId, optionId);
        }

        // Priority select
        if (id.startsWith('priority_select_')) {
          const ticketId = parseInt(id.replace('priority_select_', ''));
          const priority = interaction.values[0];
          Ticket.update(ticketId, { priority });
          const { TicketLog, StaffActivity } = require('../database/models');
          TicketLog.create({ ticket_id: ticketId, guild_id: interaction.guildId, action: 'priority_changed', actor_id: interaction.user.id, details: priority });
          StaffActivity.log(interaction.guildId, interaction.user.id, 'priority', ticketId);
          const { sendWebhookAlert } = require('../utils/webhook');
          const updated = Ticket.get(ticketId);
          sendWebhookAlert(interaction.guildId, 'priority', {
            ticket: updated,
            actorId: interaction.user.id,
            channelId: interaction.channelId,
            channelName: interaction.channel?.name,
            guildName: interaction.guild?.name,
            details: `New priority: ${priority}`
          }).catch(() => {});
          return interaction.update({ content: `Priority set to **${priority}**.`, components: [] });
        }
      }

      // Modals
      if (interaction.isModalSubmit()) {
        const id = interaction.customId;

        if (id.startsWith('ticket_form_')) {
          const categoryId = parseInt(id.replace('ticket_form_', ''));
          const formData = {};
          for (const [key, value] of interaction.fields.fields) {
            formData[key] = value.value;
          }
          return createTicket(interaction, categoryId, null, formData);
        }

        if (id.startsWith('ticket_close_modal_')) {
          const ticketId = parseInt(id.replace('ticket_close_modal_', ''));
          const reason = interaction.fields.getTextInputValue('reason') || 'No reason provided';
          return closeTicket(interaction, ticketId, reason);
        }

        if (id === 'submit_email') {
          const email = interaction.fields.getTextInputValue('email');
          const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
          if (!emailRegex.test(email)) {
            return interaction.reply({ embeds: [errorEmbed('Invalid Email', 'Please provide a valid email address.')], ephemeral: true });
          }
          const { UserEmail } = require('../database/models');
          UserEmail.set(interaction.user.id, email);
          return interaction.reply({ embeds: [successEmbed('Email Saved', `Your email **${email}** has been saved. You will receive ticket notifications via email.`)], ephemeral: true });
        }
      }
    } catch (error) {
      console.error('[Interaction Error]', error);
      // Ignore expired interactions (10062 Unknown interaction / 40060 already acknowledged)
      if (error && (error.code === 10062 || error.code === 40060)) return;
      const payload = { embeds: [errorEmbed('Error', 'An unexpected error occurred. Please try again.')], ephemeral: true };
      try {
        if (interaction.deferred || interaction.replied) {
          await interaction.followUp(payload);
        } else {
          await interaction.reply(payload);
        }
      } catch (_) {
        // Interaction token already expired — nothing we can do
      }
    }
  }
};

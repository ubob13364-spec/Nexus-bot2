const db = require('./db');

const Guild = {
  get(guildId) {
    return db.prepare('SELECT * FROM guilds WHERE guild_id = ?').get(guildId);
  },
  upsert(guildId, data = {}) {
    const existing = this.get(guildId);
    const keys = Object.keys(data || {});

    if (existing) {
      // Empty data: nothing to update (fixes /ticket setup SqliteError near ",")
      if (keys.length === 0) {
        return existing;
      }
      const fields = keys.map(k => `${k} = ?`).join(', ');
      const values = keys.map(k => data[k]);
      db.prepare(
        `UPDATE guilds SET ${fields}, updated_at = datetime('now') WHERE guild_id = ?`
      ).run(...values, guildId);
    } else {
      db.prepare(`
        INSERT INTO guilds (
          guild_id, ticket_category_id, log_channel_id, transcript_channel_id,
          staff_role_ids, admin_role_ids, support_role_ids, ticket_prefix,
          max_open_tickets, welcome_message
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        guildId,
        data.ticket_category_id || null,
        data.log_channel_id || null,
        data.transcript_channel_id || null,
        data.staff_role_ids || '[]',
        data.admin_role_ids || '[]',
        data.support_role_ids || '[]',
        data.ticket_prefix || 'ticket',
        data.max_open_tickets ?? 1,
        data.welcome_message || 'Thank you for creating a ticket. A staff member will assist you shortly.'
      );
    }
    return this.get(guildId);
  },
  getStaffRoles(guildId) {
    const g = this.get(guildId);
    if (!g) return [];
    try { return JSON.parse(g.staff_role_ids || '[]'); } catch { return []; }
  },
  getAdminRoles(guildId) {
    const g = this.get(guildId);
    if (!g) return [];
    try { return JSON.parse(g.admin_role_ids || '[]'); } catch { return []; }
  }
};

const TicketPanel = {
  create(data) {
    const result = db.prepare(`
      INSERT INTO ticket_panels (guild_id, name, description, channel_id, message_id, embed_title, embed_description, embed_color, embed_image, embed_thumbnail)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      data.guild_id, data.name, data.description || null, data.channel_id || null, data.message_id || null,
      data.embed_title || 'Support Tickets', data.embed_description || 'Select a category below to open a ticket.',
      data.embed_color || '#5865F2', data.embed_image || null, data.embed_thumbnail || null
    );
    return this.get(result.lastInsertRowid);
  },
  get(id) {
    return db.prepare('SELECT * FROM ticket_panels WHERE id = ?').get(id);
  },
  getByGuild(guildId) {
    return db.prepare('SELECT * FROM ticket_panels WHERE guild_id = ? AND is_active = 1 ORDER BY id').all(guildId);
  },
  update(id, data) {
    const keys = Object.keys(data || {});
    if (keys.length === 0) return this.get(id);
    const fields = keys.map(k => `${k} = ?`).join(', ');
    db.prepare(`UPDATE ticket_panels SET ${fields} WHERE id = ?`).run(...keys.map(k => data[k]), id);
    return this.get(id);
  },
  delete(id) {
    db.prepare('DELETE FROM ticket_panels WHERE id = ?').run(id);
  }
};

const TicketCategory = {
  create(data) {
    const result = db.prepare(`
      INSERT INTO ticket_categories (panel_id, guild_id, name, description, emoji, category_type, form_fields, open_message, category_channel_id, staff_role_ids, priority, sort_order)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      data.panel_id || null, data.guild_id, data.name, data.description || null, data.emoji || null,
      data.category_type || 'support', data.form_fields || '[]', data.open_message || null,
      data.category_channel_id || null, data.staff_role_ids || '[]', data.priority || 'Medium', data.sort_order || 0
    );
    return this.get(result.lastInsertRowid);
  },
  get(id) {
    return db.prepare('SELECT * FROM ticket_categories WHERE id = ?').get(id);
  },
  getByGuild(guildId) {
    return db.prepare('SELECT * FROM ticket_categories WHERE guild_id = ? AND is_active = 1 ORDER BY sort_order, id').all(guildId);
  },
  getByPanel(panelId) {
    return db.prepare('SELECT * FROM ticket_categories WHERE panel_id = ? AND is_active = 1 ORDER BY sort_order, id').all(panelId);
  },
  update(id, data) {
    const keys = Object.keys(data || {});
    if (keys.length === 0) return this.get(id);
    const fields = keys.map(k => `${k} = ?`).join(', ');
    db.prepare(`UPDATE ticket_categories SET ${fields} WHERE id = ?`).run(...keys.map(k => data[k]), id);
    return this.get(id);
  },
  delete(id) {
    db.prepare('UPDATE ticket_categories SET is_active = 0 WHERE id = ?').run(id);
  },
  reorder(ids) {
    const stmt = db.prepare('UPDATE ticket_categories SET sort_order = ? WHERE id = ?');
    ids.forEach((id, index) => stmt.run(index, id));
  }
};

const OrderMenu = {
  create(data) {
    const result = db.prepare(`
      INSERT INTO order_menus (guild_id, name, description, placeholder, panel_id, category_id, sort_order)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      data.guild_id, data.name, data.description || null, data.placeholder || 'Select an item to order...',
      data.panel_id || null, data.category_id || null, data.sort_order || 0
    );
    return this.get(result.lastInsertRowid);
  },
  get(id) {
    return db.prepare('SELECT * FROM order_menus WHERE id = ?').get(id);
  },
  getByGuild(guildId) {
    return db.prepare('SELECT * FROM order_menus WHERE guild_id = ? AND is_active = 1 ORDER BY sort_order, id').all(guildId);
  },
  update(id, data) {
    const keys = Object.keys(data || {});
    if (keys.length === 0) return this.get(id);
    const fields = keys.map(k => `${k} = ?`).join(', ');
    db.prepare(`UPDATE order_menus SET ${fields} WHERE id = ?`).run(...keys.map(k => data[k]), id);
    return this.get(id);
  },
  delete(id) {
    db.prepare('UPDATE order_menus SET is_active = 0 WHERE id = ?').run(id);
  }
};

const OrderOption = {
  create(data) {
    const result = db.prepare(`
      INSERT INTO order_options (menu_id, name, description, emoji, price, price_value, category, sort_order)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      data.menu_id, data.name, data.description || null, data.emoji || null,
      data.price, data.price_value || 0, data.category || 'General', data.sort_order || 0
    );
    return this.get(result.lastInsertRowid);
  },
  get(id) {
    return db.prepare('SELECT * FROM order_options WHERE id = ?').get(id);
  },
  getByMenu(menuId) {
    return db.prepare('SELECT * FROM order_options WHERE menu_id = ? AND is_active = 1 ORDER BY sort_order, id').all(menuId);
  },
  update(id, data) {
    const keys = Object.keys(data || {});
    if (keys.length === 0) return this.get(id);
    const fields = keys.map(k => `${k} = ?`).join(', ');
    db.prepare(`UPDATE order_options SET ${fields} WHERE id = ?`).run(...keys.map(k => data[k]), id);
    return this.get(id);
  },
  delete(id) {
    db.prepare('UPDATE order_options SET is_active = 0 WHERE id = ?').run(id);
  },
  reorder(ids) {
    const stmt = db.prepare('UPDATE order_options SET sort_order = ? WHERE id = ?');
    ids.forEach((id, index) => stmt.run(index, id));
  }
};

const Ticket = {
  create(data) {
    const result = db.prepare(`
      INSERT INTO tickets (guild_id, channel_id, user_id, category_id, panel_id, order_option_id, status, priority, subject, form_data, order_details, order_price)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      data.guild_id, data.channel_id, data.user_id, data.category_id || null, data.panel_id || null,
      data.order_option_id || null, data.status || 'open', data.priority || 'Medium',
      data.subject || null, data.form_data || '{}', data.order_details || null, data.order_price || null
    );
    return this.get(result.lastInsertRowid);
  },
  get(id) {
    return db.prepare('SELECT * FROM tickets WHERE id = ?').get(id);
  },
  getByChannel(channelId) {
    return db.prepare('SELECT * FROM tickets WHERE channel_id = ?').get(channelId);
  },
  getOpenByUser(guildId, userId) {
    return db.prepare(
      `SELECT * FROM tickets WHERE guild_id = ? AND user_id = ? AND status IN ('open', 'claimed')`
    ).all(guildId, userId);
  },
  getByGuild(guildId, status = null) {
    if (status) {
      return db.prepare('SELECT * FROM tickets WHERE guild_id = ? AND status = ? ORDER BY created_at DESC').all(guildId, status);
    }
    return db.prepare('SELECT * FROM tickets WHERE guild_id = ? ORDER BY created_at DESC').all(guildId);
  },
  update(id, data) {
    const keys = Object.keys(data || {});
    if (keys.length === 0) return this.get(id);
    const fields = keys.map(k => `${k} = ?`).join(', ');
    db.prepare(
      `UPDATE tickets SET ${fields}, updated_at = datetime('now') WHERE id = ?`
    ).run(...keys.map(k => data[k]), id);
    return this.get(id);
  },
  countOpen(guildId) {
    return db.prepare(
      `SELECT COUNT(*) as count FROM tickets WHERE guild_id = ? AND status IN ('open', 'claimed')`
    ).get(guildId).count;
  },
  stats(guildId) {
    const total = db.prepare('SELECT COUNT(*) as c FROM tickets WHERE guild_id = ?').get(guildId).c;
    const open = db.prepare(
      `SELECT COUNT(*) as c FROM tickets WHERE guild_id = ? AND status IN ('open', 'claimed')`
    ).get(guildId).c;
    const closed = db.prepare(
      `SELECT COUNT(*) as c FROM tickets WHERE guild_id = ? AND status = 'closed'`
    ).get(guildId).c;
    const avgResponse = db.prepare(`
      SELECT AVG((julianday(first_response_at) - julianday(created_at)) * 24 * 60) as mins
      FROM tickets WHERE guild_id = ? AND first_response_at IS NOT NULL
    `).get(guildId);
    return { total, open, closed, avgResponseMins: avgResponse?.mins || 0 };
  }
};

const TicketNote = {
  create(ticketId, authorId, content, isStaffOnly = true) {
    const result = db.prepare(`
      INSERT INTO ticket_notes (ticket_id, author_id, content, is_staff_only) VALUES (?, ?, ?, ?)
    `).run(ticketId, authorId, content, isStaffOnly ? 1 : 0);
    return db.prepare('SELECT * FROM ticket_notes WHERE id = ?').get(result.lastInsertRowid);
  },
  getByTicket(ticketId) {
    return db.prepare('SELECT * FROM ticket_notes WHERE ticket_id = ? ORDER BY created_at').all(ticketId);
  }
};

const TicketLog = {
  create(data) {
    db.prepare(`
      INSERT INTO ticket_logs (ticket_id, guild_id, action, actor_id, details) VALUES (?, ?, ?, ?, ?)
    `).run(data.ticket_id || null, data.guild_id, data.action, data.actor_id || null, data.details || null);
  },
  getByTicket(ticketId) {
    return db.prepare('SELECT * FROM ticket_logs WHERE ticket_id = ? ORDER BY created_at').all(ticketId);
  },
  getByGuild(guildId, limit = 100) {
    return db.prepare('SELECT * FROM ticket_logs WHERE guild_id = ? ORDER BY created_at DESC LIMIT ?').all(guildId, limit);
  }
};

const StaffActivity = {
  log(guildId, userId, action, ticketId = null) {
    db.prepare(`
      INSERT INTO staff_activity (guild_id, user_id, action, ticket_id) VALUES (?, ?, ?, ?)
    `).run(guildId, userId, action, ticketId);
  },
  getLeaderboard(guildId, days = 30) {
    return db.prepare(`
      SELECT user_id, COUNT(*) as actions,
        SUM(CASE WHEN action = 'claim' THEN 1 ELSE 0 END) as claims,
        SUM(CASE WHEN action = 'close' THEN 1 ELSE 0 END) as closes,
        SUM(CASE WHEN action = 'respond' THEN 1 ELSE 0 END) as responses
      FROM staff_activity
      WHERE guild_id = ? AND created_at >= datetime('now', '-' || ? || ' days')
      GROUP BY user_id
      ORDER BY actions DESC
      LIMIT 20
    `).all(guildId, days);
  },
  getUserStats(guildId, userId) {
    return db.prepare(`
      SELECT action, COUNT(*) as count
      FROM staff_activity
      WHERE guild_id = ? AND user_id = ?
      GROUP BY action
    `).all(guildId, userId);
  }
};

const UserEmail = {
  set(userId, email) {
    db.prepare(`
      INSERT INTO user_emails (user_id, email) VALUES (?, ?)
      ON CONFLICT(user_id) DO UPDATE SET email = excluded.email, submitted_at = datetime('now')
    `).run(userId, email);
  },
  get(userId) {
    return db.prepare('SELECT * FROM user_emails WHERE user_id = ?').get(userId);
  }
};

const Transcript = {
  save(ticketId, guildId, channelId, content, htmlContent = null) {
    const result = db.prepare(`
      INSERT INTO transcripts (ticket_id, guild_id, channel_id, content, html_content) VALUES (?, ?, ?, ?, ?)
    `).run(ticketId, guildId, channelId, content, htmlContent);
    return result.lastInsertRowid;
  },
  getByTicket(ticketId) {
    return db.prepare('SELECT * FROM transcripts WHERE ticket_id = ? ORDER BY created_at DESC LIMIT 1').get(ticketId);
  }
};

const Product = {
  create(data) {
    const r = db.prepare(`
      INSERT INTO products (guild_id, name, description, emoji, image_url, price, price_value, category, menu_id, sort_order, stock)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      data.guild_id, data.name, data.description || null, data.emoji || null, data.image_url || null,
      data.price, data.price_value || 0, data.category || 'General', data.menu_id || null,
      data.sort_order || 0, data.stock ?? -1
    );
    return this.get(r.lastInsertRowid);
  },
  get(id) {
    return db.prepare('SELECT * FROM products WHERE id = ?').get(id);
  },
  getByGuild(guildId) {
    return db.prepare('SELECT * FROM products WHERE guild_id = ? AND is_active = 1 ORDER BY sort_order, id').all(guildId);
  },
  update(id, data) {
    const keys = Object.keys(data || {});
    if (keys.length === 0) return this.get(id);
    const fields = keys.map(k => `${k} = ?`).join(', ');
    db.prepare(`UPDATE products SET ${fields} WHERE id = ?`).run(...keys.map(k => data[k]), id);
    return this.get(id);
  },
  delete(id) {
    db.prepare('UPDATE products SET is_active = 0 WHERE id = ?').run(id);
  }
};

const Order = {
  create(data) {
    const r = db.prepare(`
      INSERT INTO orders (guild_id, user_id, product_id, ticket_id, product_name, product_price, status, notes, form_data)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      data.guild_id, data.user_id, data.product_id || null, data.ticket_id || null,
      data.product_name || null, data.product_price || null, data.status || 'pending',
      data.notes || null, data.form_data || '{}'
    );
    return this.get(r.lastInsertRowid);
  },
  get(id) {
    return db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
  },
  getByGuild(guildId, status = null) {
    if (status) {
      return db.prepare('SELECT * FROM orders WHERE guild_id = ? AND status = ? ORDER BY created_at DESC').all(guildId, status);
    }
    return db.prepare('SELECT * FROM orders WHERE guild_id = ? ORDER BY created_at DESC').all(guildId);
  },
  getByUser(guildId, userId) {
    return db.prepare('SELECT * FROM orders WHERE guild_id = ? AND user_id = ? ORDER BY created_at DESC').all(guildId, userId);
  },
  update(id, data) {
    const keys = Object.keys(data || {});
    if (keys.length === 0) return this.get(id);
    const fields = keys.map(k => `${k} = ?`).join(', ');
    db.prepare(
      `UPDATE orders SET ${fields}, updated_at = datetime('now') WHERE id = ?`
    ).run(...keys.map(k => data[k]), id);
    return this.get(id);
  },
  stats(guildId) {
    const total = db.prepare('SELECT COUNT(*) as c FROM orders WHERE guild_id = ?').get(guildId).c;
    const pending = db.prepare(
      `SELECT COUNT(*) as c FROM orders WHERE guild_id = ? AND status = 'pending'`
    ).get(guildId).c;
    const processing = db.prepare(
      `SELECT COUNT(*) as c FROM orders WHERE guild_id = ? AND status = 'processing'`
    ).get(guildId).c;
    const completed = db.prepare(
      `SELECT COUNT(*) as c FROM orders WHERE guild_id = ? AND status = 'completed'`
    ).get(guildId).c;
    return { total, pending, processing, completed };
  }
};

const Customer = {
  upsert(guildId, userId, data = {}) {
    const existing = this.get(guildId, userId);
    const keys = Object.keys(data || {});
    if (existing) {
      if (keys.length === 0) return existing;
      const fields = keys.map(k => `${k} = ?`).join(', ');
      db.prepare(
        `UPDATE customers SET ${fields}, updated_at = datetime('now') WHERE guild_id = ? AND user_id = ?`
      ).run(...keys.map(k => data[k]), guildId, userId);
    } else {
      db.prepare(`
        INSERT INTO customers (guild_id, user_id, email, notes, custom_data)
        VALUES (?, ?, ?, ?, ?)
      `).run(guildId, userId, data.email || null, data.notes || null, data.custom_data || '{}');
    }
    return this.get(guildId, userId);
  },
  get(guildId, userId) {
    return db.prepare('SELECT * FROM customers WHERE guild_id = ? AND user_id = ?').get(guildId, userId);
  },
  getByGuild(guildId) {
    return db.prepare('SELECT * FROM customers WHERE guild_id = ? ORDER BY updated_at DESC').all(guildId);
  },
  blacklist(guildId, userId, reason) {
    this.upsert(guildId, userId, { blacklisted: 1, blacklist_reason: reason });
  },
  unblacklist(guildId, userId) {
    this.upsert(guildId, userId, { blacklisted: 0, blacklist_reason: null });
  },
  isBlacklisted(guildId, userId) {
    const c = this.get(guildId, userId);
    return c && c.blacklisted === 1;
  }
};

const EmailTemplate = {
  create(data) {
    const r = db.prepare(
      `INSERT INTO email_templates (guild_id, name, subject, body) VALUES (?, ?, ?, ?)`
    ).run(data.guild_id, data.name, data.subject, data.body);
    return db.prepare('SELECT * FROM email_templates WHERE id = ?').get(r.lastInsertRowid);
  },
  getByGuild(guildId) {
    return db.prepare('SELECT * FROM email_templates WHERE guild_id = ?').all(guildId);
  },
  get(id) {
    return db.prepare('SELECT * FROM email_templates WHERE id = ?').get(id);
  },
  delete(id) {
    db.prepare('DELETE FROM email_templates WHERE id = ?').run(id);
  }
};

const StaffMember = {
  hire(guildId, userId, hiredBy, roleTitle = 'Staff') {
    db.prepare(`
      INSERT INTO staff_members (guild_id, user_id, role_title, hired_by, active)
      VALUES (?, ?, ?, ?, 1)
      ON CONFLICT(guild_id, user_id) DO UPDATE SET active = 1, role_title = excluded.role_title, hired_by = excluded.hired_by, hired_at = datetime('now')
    `).run(guildId, userId, roleTitle, hiredBy);
    return this.get(guildId, userId);
  },
  fire(guildId, userId) {
    db.prepare('UPDATE staff_members SET active = 0 WHERE guild_id = ? AND user_id = ?').run(guildId, userId);
  },
  get(guildId, userId) {
    return db.prepare('SELECT * FROM staff_members WHERE guild_id = ? AND user_id = ?').get(guildId, userId);
  },
  getActive(guildId) {
    return db.prepare('SELECT * FROM staff_members WHERE guild_id = ? AND active = 1').all(guildId);
  },
  addStrike(guildId, userId) {
    db.prepare('UPDATE staff_members SET strikes = strikes + 1 WHERE guild_id = ? AND user_id = ?').run(guildId, userId);
  }
};

const StaffWarning = {
  create(guildId, userId, issuerId, reason) {
    const r = db.prepare(
      `INSERT INTO staff_warnings (guild_id, user_id, issuer_id, reason) VALUES (?, ?, ?, ?)`
    ).run(guildId, userId, issuerId, reason);
    StaffMember.addStrike(guildId, userId);
    return r.lastInsertRowid;
  },
  getByUser(guildId, userId) {
    return db.prepare('SELECT * FROM staff_warnings WHERE guild_id = ? AND user_id = ? ORDER BY created_at DESC').all(guildId, userId);
  }
};

const StaffLeave = {
  create(data) {
    const r = db.prepare(`
      INSERT INTO staff_leave (guild_id, user_id, reason, start_date, end_date, status)
      VALUES (?, ?, ?, ?, ?, 'pending')
    `).run(data.guild_id, data.user_id, data.reason || null, data.start_date, data.end_date);
    return db.prepare('SELECT * FROM staff_leave WHERE id = ?').get(r.lastInsertRowid);
  },
  getPending(guildId) {
    return db.prepare(
      `SELECT * FROM staff_leave WHERE guild_id = ? AND status = 'pending' ORDER BY created_at`
    ).all(guildId);
  },
  review(id, status, reviewedBy) {
    db.prepare(
      `UPDATE staff_leave SET status = ?, reviewed_by = ? WHERE id = ?`
    ).run(status, reviewedBy, id);
  },
  getByUser(guildId, userId) {
    return db.prepare('SELECT * FROM staff_leave WHERE guild_id = ? AND user_id = ? ORDER BY created_at DESC').all(guildId, userId);
  }
};

const Warning = {
  create(guildId, userId, moderatorId, reason) {
    const r = db.prepare(
      `INSERT INTO warnings (guild_id, user_id, moderator_id, reason) VALUES (?, ?, ?, ?)`
    ).run(guildId, userId, moderatorId, reason);
    return r.lastInsertRowid;
  },
  getByUser(guildId, userId) {
    return db.prepare('SELECT * FROM warnings WHERE guild_id = ? AND user_id = ? ORDER BY created_at DESC').all(guildId, userId);
  },
  count(guildId, userId) {
    return db.prepare('SELECT COUNT(*) as c FROM warnings WHERE guild_id = ? AND user_id = ?').get(guildId, userId).c;
  },
  clear(guildId, userId) {
    db.prepare('DELETE FROM warnings WHERE guild_id = ? AND user_id = ?').run(guildId, userId);
  }
};

const ModLog = {
  create(data) {
    db.prepare(
      `INSERT INTO mod_logs (guild_id, action, user_id, moderator_id, reason, details) VALUES (?, ?, ?, ?, ?, ?)`
    ).run(
      data.guild_id, data.action, data.user_id || null, data.moderator_id || null,
      data.reason || null, data.details || null
    );
  },
  getByGuild(guildId, limit = 50) {
    return db.prepare('SELECT * FROM mod_logs WHERE guild_id = ? ORDER BY created_at DESC LIMIT ?').all(guildId, limit);
  }
};

const AutoMod = {
  get(guildId) {
    let row = db.prepare('SELECT * FROM automod_settings WHERE guild_id = ?').get(guildId);
    if (!row) {
      db.prepare('INSERT INTO automod_settings (guild_id) VALUES (?)').run(guildId);
      row = db.prepare('SELECT * FROM automod_settings WHERE guild_id = ?').get(guildId);
    }
    return row;
  },
  update(guildId, data) {
    this.get(guildId);
    const keys = Object.keys(data || {});
    if (keys.length === 0) return this.get(guildId);
    const fields = keys.map(k => `${k} = ?`).join(', ');
    db.prepare(`UPDATE automod_settings SET ${fields} WHERE guild_id = ?`).run(...keys.map(k => data[k]), guildId);
    return this.get(guildId);
  }
};

const WelcomeConfig = {
  get(guildId) {
    let row = db.prepare('SELECT * FROM welcome_config WHERE guild_id = ?').get(guildId);
    if (!row) {
      db.prepare('INSERT INTO welcome_config (guild_id) VALUES (?)').run(guildId);
      row = db.prepare('SELECT * FROM welcome_config WHERE guild_id = ?').get(guildId);
    }
    return row;
  },
  update(guildId, data) {
    this.get(guildId);
    const keys = Object.keys(data || {});
    if (keys.length === 0) return this.get(guildId);
    const fields = keys.map(k => `${k} = ?`).join(', ');
    db.prepare(`UPDATE welcome_config SET ${fields} WHERE guild_id = ?`).run(...keys.map(k => data[k]), guildId);
    return this.get(guildId);
  }
};

const Giveaway = {
  create(data) {
    const r = db.prepare(`
      INSERT INTO giveaways (guild_id, channel_id, message_id, prize, winners_count, ends_at, host_id)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      data.guild_id, data.channel_id, data.message_id || null, data.prize,
      data.winners_count || 1, data.ends_at, data.host_id
    );
    return this.get(r.lastInsertRowid);
  },
  get(id) {
    return db.prepare('SELECT * FROM giveaways WHERE id = ?').get(id);
  },
  getActive(guildId) {
    return db.prepare(`SELECT * FROM giveaways WHERE guild_id = ? AND ended = 0`).all(guildId);
  },
  getAllActive() {
    return db.prepare(`SELECT * FROM giveaways WHERE ended = 0`).all();
  },
  update(id, data) {
    const keys = Object.keys(data || {});
    if (keys.length === 0) return this.get(id);
    const fields = keys.map(k => `${k} = ?`).join(', ');
    db.prepare(`UPDATE giveaways SET ${fields} WHERE id = ?`).run(...keys.map(k => data[k]), id);
    return this.get(id);
  }
};

const Poll = {
  create(data) {
    const r = db.prepare(`
      INSERT INTO polls (guild_id, channel_id, message_id, question, options, ends_at, host_id)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      data.guild_id, data.channel_id, data.message_id || null, data.question,
      JSON.stringify(data.options || []), data.ends_at || null, data.host_id
    );
    return this.get(r.lastInsertRowid);
  },
  get(id) {
    return db.prepare('SELECT * FROM polls WHERE id = ?').get(id);
  },
  update(id, data) {
    const keys = Object.keys(data || {});
    if (keys.length === 0) return this.get(id);
    const fields = keys.map(k => `${k} = ?`).join(', ');
    db.prepare(`UPDATE polls SET ${fields} WHERE id = ?`).run(...keys.map(k => data[k]), id);
    return this.get(id);
  }
};

const CustomEmbed = {
  create(data) {
    const r = db.prepare(`
      INSERT INTO custom_embeds (guild_id, name, title, description, color, footer, image_url, thumbnail_url, fields)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      data.guild_id, data.name, data.title || null, data.description || null, data.color || '#7C3AED',
      data.footer || null, data.image_url || null, data.thumbnail_url || null, data.fields || '[]'
    );
    return this.get(r.lastInsertRowid);
  },
  get(id) {
    return db.prepare('SELECT * FROM custom_embeds WHERE id = ?').get(id);
  },
  getByGuild(guildId) {
    return db.prepare('SELECT * FROM custom_embeds WHERE guild_id = ? ORDER BY name').all(guildId);
  },
  delete(id) {
    db.prepare('DELETE FROM custom_embeds WHERE id = ?').run(id);
  }
};

module.exports = {
  Guild, TicketPanel, TicketCategory, OrderMenu, OrderOption,
  Ticket, TicketNote, TicketLog, StaffActivity, UserEmail, Transcript,
  Product, Order, Customer, EmailTemplate,
  StaffMember, StaffWarning, StaffLeave,
  Warning, ModLog, AutoMod,
  WelcomeConfig, Giveaway, Poll, CustomEmbed,
  db
};

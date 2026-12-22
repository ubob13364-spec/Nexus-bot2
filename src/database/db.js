const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

const dbPath = process.env.DATABASE_PATH || './data/nexus.db';
const dir = path.dirname(dbPath);
if (!fs.existsSync(dir)) {
  fs.mkdirSync(dir, { recursive: true });
}

const db = new Database(dbPath);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

function initDatabase() {
  // Guilds / Settings
  db.exec(`
    CREATE TABLE IF NOT EXISTS guilds (
      guild_id TEXT PRIMARY KEY,
      ticket_category_id TEXT,
      log_channel_id TEXT,
      transcript_channel_id TEXT,
      staff_role_ids TEXT DEFAULT '[]',
      admin_role_ids TEXT DEFAULT '[]',
      support_role_ids TEXT DEFAULT '[]',
      ticket_prefix TEXT DEFAULT 'ticket',
      max_open_tickets INTEGER DEFAULT 1,
      claim_required INTEGER DEFAULT 0,
      auto_close_hours INTEGER DEFAULT 0,
      welcome_message TEXT DEFAULT 'Thank you for creating a ticket. A staff member will assist you shortly.',
      close_message TEXT DEFAULT 'This ticket has been closed.',
      panel_channel_id TEXT,
      panel_message_id TEXT,
      webhook_url TEXT,
      webhook_events TEXT DEFAULT '["created","claimed","closed","reopened","deleted","priority"]',
      webhook_enabled INTEGER DEFAULT 1,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS ticket_panels (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      guild_id TEXT NOT NULL,
      name TEXT NOT NULL,
      description TEXT,
      channel_id TEXT,
      message_id TEXT,
      embed_title TEXT DEFAULT 'Support Tickets',
      embed_description TEXT DEFAULT 'Select a category below to open a ticket.',
      embed_color TEXT DEFAULT '#5865F2',
      embed_image TEXT,
      embed_thumbnail TEXT,
      button_style TEXT DEFAULT 'Primary',
      is_active INTEGER DEFAULT 1,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (guild_id) REFERENCES guilds(guild_id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS ticket_categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      panel_id INTEGER,
      guild_id TEXT NOT NULL,
      name TEXT NOT NULL,
      description TEXT,
      emoji TEXT,
      category_type TEXT DEFAULT 'support', -- support, purchase, billing, partnership, report, custom
      form_fields TEXT DEFAULT '[]',
      open_message TEXT,
      category_channel_id TEXT, -- Discord category for tickets of this type
      staff_role_ids TEXT DEFAULT '[]',
      priority TEXT DEFAULT 'Medium',
      sort_order INTEGER DEFAULT 0,
      is_active INTEGER DEFAULT 1,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (panel_id) REFERENCES ticket_panels(id) ON DELETE SET NULL,
      FOREIGN KEY (guild_id) REFERENCES guilds(guild_id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS order_menus (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      guild_id TEXT NOT NULL,
      name TEXT NOT NULL,
      description TEXT,
      placeholder TEXT DEFAULT 'Select an item to order...',
      panel_id INTEGER,
      category_id INTEGER, -- links to a purchase category
      is_active INTEGER DEFAULT 1,
      sort_order INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (guild_id) REFERENCES guilds(guild_id) ON DELETE CASCADE,
      FOREIGN KEY (panel_id) REFERENCES ticket_panels(id) ON DELETE SET NULL,
      FOREIGN KEY (category_id) REFERENCES ticket_categories(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS order_options (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      menu_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      description TEXT,
      emoji TEXT,
      price TEXT NOT NULL,
      price_value REAL DEFAULT 0,
      category TEXT DEFAULT 'General',
      sort_order INTEGER DEFAULT 0,
      is_active INTEGER DEFAULT 1,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (menu_id) REFERENCES order_menus(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS tickets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      guild_id TEXT NOT NULL,
      channel_id TEXT UNIQUE NOT NULL,
      user_id TEXT NOT NULL,
      category_id INTEGER,
      panel_id INTEGER,
      order_option_id INTEGER,
      status TEXT DEFAULT 'open', -- open, claimed, closed, deleted
      priority TEXT DEFAULT 'Medium',
      claimed_by TEXT,
      claimed_at TEXT,
      closed_by TEXT,
      closed_at TEXT,
      reopened_by TEXT,
      reopened_at TEXT,
      subject TEXT,
      form_data TEXT DEFAULT '{}',
      order_details TEXT,
      order_price TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now')),
      first_response_at TEXT,
      resolved_at TEXT,
      FOREIGN KEY (guild_id) REFERENCES guilds(guild_id) ON DELETE CASCADE,
      FOREIGN KEY (category_id) REFERENCES ticket_categories(id) ON DELETE SET NULL,
      FOREIGN KEY (order_option_id) REFERENCES order_options(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS ticket_participants (
      ticket_id INTEGER NOT NULL,
      user_id TEXT NOT NULL,
      added_by TEXT,
      added_at TEXT DEFAULT (datetime('now')),
      PRIMARY KEY (ticket_id, user_id),
      FOREIGN KEY (ticket_id) REFERENCES tickets(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS ticket_notes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ticket_id INTEGER NOT NULL,
      author_id TEXT NOT NULL,
      content TEXT NOT NULL,
      is_staff_only INTEGER DEFAULT 1,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (ticket_id) REFERENCES tickets(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS ticket_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ticket_id INTEGER,
      guild_id TEXT NOT NULL,
      action TEXT NOT NULL,
      actor_id TEXT,
      details TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (ticket_id) REFERENCES tickets(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS staff_activity (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      guild_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      action TEXT NOT NULL, -- claim, close, respond, note, etc.
      ticket_id INTEGER,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (ticket_id) REFERENCES tickets(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS user_emails (
      user_id TEXT PRIMARY KEY,
      email TEXT NOT NULL,
      verified INTEGER DEFAULT 0,
      submitted_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS transcripts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ticket_id INTEGER NOT NULL,
      guild_id TEXT NOT NULL,
      channel_id TEXT,
      content TEXT,
      html_content TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (ticket_id) REFERENCES tickets(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS email_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ticket_id INTEGER,
      guild_id TEXT NOT NULL,
      sender_id TEXT NOT NULL,
      recipient_email TEXT NOT NULL,
      subject TEXT,
      status TEXT DEFAULT 'sent',
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT,
      updated_at TEXT DEFAULT (datetime('now'))
    );

    -- ========== ORDERS ==========
    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      guild_id TEXT NOT NULL,
      name TEXT NOT NULL,
      description TEXT,
      emoji TEXT,
      image_url TEXT,
      price TEXT NOT NULL,
      price_value REAL DEFAULT 0,
      category TEXT DEFAULT 'General',
      menu_id INTEGER,
      sort_order INTEGER DEFAULT 0,
      is_active INTEGER DEFAULT 1,
      stock INTEGER DEFAULT -1,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (menu_id) REFERENCES order_menus(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      guild_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      product_id INTEGER,
      ticket_id INTEGER,
      product_name TEXT,
      product_price TEXT,
      status TEXT DEFAULT 'pending',
      notes TEXT,
      staff_id TEXT,
      form_data TEXT DEFAULT '{}',
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now')),
      completed_at TEXT,
      FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE SET NULL,
      FOREIGN KEY (ticket_id) REFERENCES tickets(id) ON DELETE SET NULL
    );

    -- ========== CUSTOMERS ==========
    CREATE TABLE IF NOT EXISTS customers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      guild_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      email TEXT,
      notes TEXT,
      total_orders INTEGER DEFAULT 0,
      total_spent REAL DEFAULT 0,
      blacklisted INTEGER DEFAULT 0,
      blacklist_reason TEXT,
      custom_data TEXT DEFAULT '{}',
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now')),
      UNIQUE(guild_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS email_templates (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      guild_id TEXT NOT NULL,
      name TEXT NOT NULL,
      subject TEXT NOT NULL,
      body TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now'))
    );

    -- ========== STAFF ==========
    CREATE TABLE IF NOT EXISTS staff_members (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      guild_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      role_title TEXT DEFAULT 'Staff',
      hired_by TEXT,
      hired_at TEXT DEFAULT (datetime('now')),
      active INTEGER DEFAULT 1,
      strikes INTEGER DEFAULT 0,
      notes TEXT,
      UNIQUE(guild_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS staff_warnings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      guild_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      issuer_id TEXT NOT NULL,
      reason TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS staff_leave (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      guild_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      reason TEXT,
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      status TEXT DEFAULT 'pending',
      reviewed_by TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );

    -- ========== MODERATION ==========
    CREATE TABLE IF NOT EXISTS warnings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      guild_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      moderator_id TEXT NOT NULL,
      reason TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS mutes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      guild_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      moderator_id TEXT NOT NULL,
      reason TEXT,
      expires_at TEXT,
      active INTEGER DEFAULT 1,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS mod_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      guild_id TEXT NOT NULL,
      action TEXT NOT NULL,
      user_id TEXT,
      moderator_id TEXT,
      reason TEXT,
      details TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS automod_settings (
      guild_id TEXT PRIMARY KEY,
      anti_spam INTEGER DEFAULT 0,
      anti_invite INTEGER DEFAULT 0,
      anti_links INTEGER DEFAULT 0,
      max_mentions INTEGER DEFAULT 5,
      spam_threshold INTEGER DEFAULT 5,
      mute_role_id TEXT,
      log_channel_id TEXT,
      ignored_channels TEXT DEFAULT '[]',
      ignored_roles TEXT DEFAULT '[]'
    );

    -- ========== SERVER ==========
    CREATE TABLE IF NOT EXISTS welcome_config (
      guild_id TEXT PRIMARY KEY,
      enabled INTEGER DEFAULT 0,
      channel_id TEXT,
      message TEXT DEFAULT 'Welcome {user} to **{server}**!',
      embed_enabled INTEGER DEFAULT 1,
      embed_title TEXT DEFAULT 'Welcome!',
      embed_description TEXT DEFAULT 'Welcome {user} to **{server}**! You are member #{memberCount}.',
      embed_color TEXT DEFAULT '#7C3AED',
      embed_image TEXT,
      embed_thumbnail TEXT,
      auto_role_ids TEXT DEFAULT '[]',
      goodbye_enabled INTEGER DEFAULT 0,
      goodbye_channel_id TEXT,
      goodbye_message TEXT DEFAULT '{user} has left the server.'
    );

    CREATE TABLE IF NOT EXISTS giveaways (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      guild_id TEXT NOT NULL,
      channel_id TEXT NOT NULL,
      message_id TEXT,
      prize TEXT NOT NULL,
      winners_count INTEGER DEFAULT 1,
      ends_at TEXT NOT NULL,
      host_id TEXT NOT NULL,
      ended INTEGER DEFAULT 0,
      winner_ids TEXT DEFAULT '[]',
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS polls (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      guild_id TEXT NOT NULL,
      channel_id TEXT NOT NULL,
      message_id TEXT,
      question TEXT NOT NULL,
      options TEXT NOT NULL,
      votes TEXT DEFAULT '{}',
      ends_at TEXT,
      host_id TEXT NOT NULL,
      ended INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS custom_embeds (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      guild_id TEXT NOT NULL,
      name TEXT NOT NULL,
      title TEXT,
      description TEXT,
      color TEXT DEFAULT '#7C3AED',
      footer TEXT,
      image_url TEXT,
      thumbnail_url TEXT,
      fields TEXT DEFAULT '[]',
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS announcement_templates (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      guild_id TEXT NOT NULL,
      name TEXT NOT NULL,
      content TEXT,
      embed_json TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );
  `);

  // Indexes
  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_tickets_guild ON tickets(guild_id);
    CREATE INDEX IF NOT EXISTS idx_tickets_user ON tickets(user_id);
    CREATE INDEX IF NOT EXISTS idx_tickets_status ON tickets(status);
    CREATE INDEX IF NOT EXISTS idx_tickets_channel ON tickets(channel_id);
    CREATE INDEX IF NOT EXISTS idx_staff_activity_user ON staff_activity(user_id);
    CREATE INDEX IF NOT EXISTS idx_order_options_menu ON order_options(menu_id);
    CREATE INDEX IF NOT EXISTS idx_orders_guild ON orders(guild_id);
    CREATE INDEX IF NOT EXISTS idx_orders_user ON orders(user_id);
    CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
    CREATE INDEX IF NOT EXISTS idx_customers_guild_user ON customers(guild_id, user_id);
    CREATE INDEX IF NOT EXISTS idx_warnings_user ON warnings(guild_id, user_id);
    CREATE INDEX IF NOT EXISTS idx_mod_logs_guild ON mod_logs(guild_id);
    CREATE INDEX IF NOT EXISTS idx_giveaways_guild ON giveaways(guild_id);
  `);

  // Safe migrations for existing databases
  const guildCols = db.prepare(`PRAGMA table_info(guilds)`).all().map(c => c.name);
  const migrations = [
    { name: 'webhook_url', sql: `ALTER TABLE guilds ADD COLUMN webhook_url TEXT` },
    { name: 'webhook_events', sql: `ALTER TABLE guilds ADD COLUMN webhook_events TEXT DEFAULT '["created","claimed","closed","reopened","deleted","priority"]'` },
    { name: 'webhook_enabled', sql: `ALTER TABLE guilds ADD COLUMN webhook_enabled INTEGER DEFAULT 1` },
    { name: 'mod_log_channel_id', sql: `ALTER TABLE guilds ADD COLUMN mod_log_channel_id TEXT` },
    { name: 'mute_role_id', sql: `ALTER TABLE guilds ADD COLUMN mute_role_id TEXT` }
  ];
  for (const m of migrations) {
    if (!guildCols.includes(m.name)) {
      try {
        db.exec(m.sql);
        console.log(`[Database] Migrated: added ${m.name}`);
      } catch (e) {}
    }
  }

  console.log('[Database] Initialized successfully');
}

initDatabase();

module.exports = db;

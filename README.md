# Nexus — All-in-One Discord Management Bot

Tickets, orders, customers, staff, moderation, and server tools.  
**No web dashboard** — everything is configured in Discord via slash commands.

**Main file:** `index.js` · **Start:** `npm start` · **Quaxly compatible**

---

## Features

- **Tickets** — panels, categories, claim/close/transfer, notes, transcripts, webhooks, DMs  
- **Orders** — dropdown menus, products, statuses, customer notifications  
- **Customers** — profiles, blacklist, order history, `/email`, `/dm`  
- **Staff** — hire/fire, strikes, leave, stats  
- **Moderation** — warn, mute, kick, ban, anti-spam, anti-invite  
- **Server** — welcome, auto-roles, announce, embeds, giveaways, polls  

SQLite persistence + optional SMTP email. All settings via Discord commands.

---

## Install (Quaxly / VPS / local)

```bash
npm install
cp .env.example .env
# set DISCORD_TOKEN and CLIENT_ID
npm run register
npm start
```

### Environment
```
DISCORD_TOKEN=
CLIENT_ID=
DATABASE_PATH=./data/nexus.db
# optional email
SMTP_HOST= SMTP_PORT=587 SMTP_USER= SMTP_PASS= SMTP_FROM=
```

### Bot permissions
Manage Channels, Manage Roles, Kick, Ban, Moderate Members, Send Messages, Embed Links, Attach Files, Manage Messages, Read History.

Enable **Server Members Intent** and **Message Content Intent**.

---

## First-time setup (all in Discord)

```
/ticket setup              # default categories + panel
/config staffrole @Support
/config ticket-category #Tickets
/config logs #ticket-logs
/config transcripts #transcripts
/panel send                # or /ticket panel
/ordermenu create name:Shop
/products add menu_id:1 name:Premium price:$29.99
/panel send                # refresh panel with order dropdown
```

---

## Configuration commands

| Command | Purpose |
|---------|---------|
| `/config` | Logs, roles, webhook, welcome, automod, prefix, max tickets |
| `/panel` | Create / edit / send ticket panels |
| `/category` | Ticket categories |
| `/ordermenu` | Order dropdown menus |
| `/products` | Products inside menus |
| `/ticketsetup` | Quick ticket setup helpers |
| `/staff` | Hire, fire, strikes, leave |
| `/server` | Stats, welcome, autorole, automod |

---

## Other commands

Tickets: `/close` `/claim` `/unclaim` `/reopen` `/rename` `/add` `/remove` `/priority` `/note` `/transfer` `/transcript` `/delete` `/mytickets` `/ticketstats`  

Orders: `/order status|view|list|note`  

Customers: `/customer` `/email` `/dm`  

Mod: `/warn` `/warnings` `/mute` `/unmute` `/kick` `/ban`  

Server: `/announce` `/embed` `/giveaway` `/poll`

---

## Structure

```
index.js          # entry
src/commands/     # all slash commands
src/events/
src/database/     # SQLite
src/utils/        # tickets, email, webhooks, transcripts
data/             # persistent DB (keep on host)
```

Brand: **Nexus**

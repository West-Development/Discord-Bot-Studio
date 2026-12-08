const EMBED_CHILD_TYPES = ['embed_author', 'embed_title', 'send_message', 'embed_field', 'embed_media', 'embed_banner', 'embed_footer', 'embed_timestamp'];

const STUDIO_REPORT_FN = "function __studioReport(err, idx, label, type) { try { var __c = (err && (err.code != null ? err.code : (err.rawError && err.rawError.code))) || ''; var __m = String((err && (err.message || err)) || 'Unknown error'); var __s = String((err && err.stack) || '').split('\\n').slice(0, 5).join('\\n'); process.stderr.write('[STUDIO_ERR] ' + JSON.stringify({ type: type || 'Command', sourceName: (module.exports && module.exports.name) || 'unknown', actionIndex: (idx == null ? null : idx), actionLabel: label || '', code: String(__c), message: __m, stack: __s }) + '\\n'); } catch (_) {} }\n";

function compileEmbedContainer(flatActions, startIndex, indent, isEvent) {
  const d = flatActions[startIndex].data || {};
  let out = `${indent}{\n`;
  out += `${indent}  const __safeUrl = (u) => { const s = String(u || '').trim(); return /^https?:\\/\\//i.test(s) ? s : undefined; };\n`;
  out += `${indent}  const __embed = new EmbedBuilder().setColor(${JSON.stringify(d.color || '#2b82d9')});\n`;
  out += `${indent}  let __hasEmbedBody = false;\n`;
  out += `${indent}  let __hasEmbedImg = false;\n`;
  out += `${indent}  let __embedTitle = '';\n`;

  let j = startIndex + 1;
  while (j < flatActions.length && EMBED_CHILD_TYPES.includes(flatActions[j].type)) {
    const child = flatActions[j];
    const cd = child.data || {};
    if (child.type === 'embed_author') {
      out += `${indent}  {\n`;
      out += `${indent}    const __aName = await __formatText(${JSON.stringify(cd.name || '')});\n`;
      out += `${indent}    const __aIcon = __safeUrl(await __formatText(${JSON.stringify(cd.iconUrl || '')}));\n`;
      out += `${indent}    const __aUrl = __safeUrl(await __formatText(${JSON.stringify(cd.url || '')}));\n`;
      out += `${indent}    if (__aName || __aIcon) __embed.setAuthor({ name: __aName || '\\u200B', iconURL: __aIcon, url: __aUrl }); __hasEmbedBody = true;\n`;
      out += `${indent}  }\n`;
    } else if (child.type === 'embed_title') {
      out += `${indent}  {\n`;
      out += `${indent}    const __tStr = await __formatText(${JSON.stringify(cd.title || '')});\n`;
      out += `${indent}    if (__tStr) { __embed.setTitle(__tStr); __embedTitle = __tStr; __hasEmbedBody = true; }\n`;
      out += `${indent}    const __tUrl = __safeUrl(await __formatText(${JSON.stringify(cd.url || '')}));\n`;
      out += `${indent}    if (__tUrl) __embed.setURL(__tUrl);\n`;
      out += `${indent}  }\n`;
    } else if (child.type === 'send_message') {
      out += `${indent}  __hasEmbedBody = true;\n`;
      out += `${indent}  __embed.setDescription((await __formatText(${JSON.stringify(cd.message || '')})) || '\\u200B');\n`;
    } else if (child.type === 'embed_field') {
      out += `${indent}  __hasEmbedBody = true;\n`;
      out += `${indent}  __embed.addFields({ name: (await __formatText(${JSON.stringify(cd.name || '\u200B')})) || '\\u200B', value: (await __formatText(${JSON.stringify(cd.value || '\u200B')})) || '\\u200B', inline: Boolean(${!!cd.inline}) });\n`;
    } else if (child.type === 'embed_media') {
      if (cd.thumbnail) out += `${indent}  { const __th = __safeUrl(await __formatText(${JSON.stringify(cd.thumbnail)})); if (__th) { __embed.setThumbnail(__th); __hasEmbedBody = true; } }\n`;
      if (cd.image) out += `${indent}  { const __im = __safeUrl(await __formatText(${JSON.stringify(cd.image)})); if (__im) { __embed.setImage(__im); __hasEmbedImg = true; } }\n`;
    } else if (child.type === 'embed_banner') {
      out += `${indent}  { const __bi = __safeUrl(await __formatText(${JSON.stringify(cd.image || '')})); if (__bi) { __embed.setImage(__bi); __hasEmbedImg = true; } }\n`;
    } else if (child.type === 'embed_footer') {
      out += `${indent}  {\n`;
      out += `${indent}    const __fTxt = await __formatText(${JSON.stringify(cd.text || '')});\n`;
      out += `${indent}    const __fIcon = __safeUrl(await __formatText(${JSON.stringify(cd.iconUrl || '')}));\n`;
      out += `${indent}    if (__fTxt || __fIcon) __embed.setFooter({ text: __fTxt || '\\u200B', iconURL: __fIcon }); __hasEmbedBody = true;\n`;
      out += `${indent}  }\n`;
    }
 else if (child.type === 'embed_timestamp') {
      out += `${indent}  __embed.setTimestamp();\n`;
    }
    j++;
  }

  out += `${indent}  if (!__hasEmbedBody && !__hasEmbedImg) __embed.setDescription('\\u200B');\n`;
  out += `${indent}  const __opts = { embeds: [__embed], allowedMentions: { parse: ['users', 'roles'] } };\n`;
  if (d.content) out += `${indent}  __opts.content = await __formatText(${JSON.stringify(d.content)});\n`;
  if (d.ephemeral && !isEvent) out += `${indent}  __opts.flags = MessageFlags.Ephemeral;\n`;

  out += `${indent}  const __targetChId = await __formatText(${JSON.stringify(d.channelId || '')});\n`;
  out += `${indent}  const __cleanChId = String(__targetChId || '').replace(/[<#>]/g, '').trim();\n`;
  out += `${indent}  if (__cleanChId) {\n`;
  out += `${indent}    const __ch = guild?.channels?.cache?.get(__cleanChId) || client?.channels?.cache?.get(__cleanChId) || await client?.channels?.fetch(__cleanChId).catch(() => null);\n`;
  out += `${indent}    const __skipIfExists = ${JSON.stringify(!!d.skipIfExists)};\n`;
  out += `${indent}    let __shouldSend = true;\n`;
  out += `${indent}    if (__skipIfExists && __ch && __ch.messages?.fetch) {\n`;
  out += `${indent}      const __recent = await __ch.messages.fetch({ limit: 50 }).catch(() => null);\n`;
  out += `${indent}      if (__recent) {\n`;
  out += `${indent}        const __hasDup = __recent.some((m) => m.author?.id === client.user?.id && Array.isArray(m.embeds) && m.embeds.some((e) => e.title === __embedTitle));\n`;
  out += `${indent}        if (__hasDup) __shouldSend = false;\n`;
  out += `${indent}      }\n`;
  out += `${indent}    }\n`;
  out += `${indent}    if (__ch && __ch.send && __shouldSend) await __ch.send(__opts).catch(() => null);\n`;
  out += `${indent}  } else {\n`;
  if (isEvent) {
    out += `${indent}    const __evCh = message?.channel || (arg1?.channelId ? (guild?.channels?.cache?.get(arg1.channelId) || client?.channels?.cache?.get(arg1.channelId)) : null);\n`;
    out += `${indent}    if (__evCh && __evCh.send) await __evCh.send(__opts).catch(() => null);\n`;
  } else {
    out += `${indent}    if (interaction) {\n`;
    out += `${indent}      if (interaction.deferred && !interaction.replied) await interaction.editReply(__opts);\n`;
    out += `${indent}      else if (interaction.replied) await interaction.followUp(__opts);\n`;
    out += `${indent}      else await (interaction.deferred && !interaction.replied ? interaction.editReply : interaction.reply).call(interaction, __opts);\n`;
    out += `${indent}    } else if (message) await message.reply(__opts);\n`;
  }
  out += `${indent}  }\n`;
  out += `${indent}}\n`;

  return { code: out, nextIndex: j - 1 };
}

function compileDmContainer(flatActions, startIndex, indent) {
  let out = `${indent}{\n`;
  out += `${indent}  const __dmUid = lastAffectedUserId || targetUserId || executorMember?.id;\n`;
  out += `${indent}  const __dmUser = __dmUid ? await client.users.fetch(__dmUid).catch(() => null) : null;\n`;
  out += `${indent}  if (__dmUser) {\n`;

  let j = startIndex + 1;
  while (j < flatActions.length) {
    const child = flatActions[j];
    const cd = child.data || {};

    if (child.type === 'send_message') {
      out += `${indent}    const __dmMsg = await __formatText(${JSON.stringify(cd.message || '')});\n`;
      out += `${indent}    if (__dmMsg) await __dmUser.send({ content: __dmMsg }).catch(() => null);\n`;
      j++;
    } else if (child.type === 'create_embed') {
      out += `${indent}    {\n`;
      out += `${indent}      const __embed = new EmbedBuilder().setColor(${JSON.stringify(cd.color || '#2b82d9')});\n`;
      out += `${indent}      let __hasEmbedBody = false;\n`;
      let k = j + 1;
      while (k < flatActions.length && EMBED_CHILD_TYPES.includes(flatActions[k].type)) {
        const sub = flatActions[k];
        const sd = sub.data || {};
        if (sub.type === 'embed_title') {
          out += `${indent}      __embed.setTitle(await __formatText(${JSON.stringify(sd.title || '')}));\n`;
          if (sd.url) out += `${indent}      __embed.setURL(${JSON.stringify(sd.url)});\n`;
        } else if (sub.type === 'send_message') {
          out += `${indent}      __hasEmbedBody = true;\n`;
          out += `${indent}      __embed.setDescription(await __formatText(${JSON.stringify(sd.message || '')}));\n`;
        } else if (sub.type === 'embed_field') {
          out += `${indent}      __hasEmbedBody = true;\n`;
          out += `${indent}      __embed.addFields({ name: await __formatText(${JSON.stringify(sd.name || '\u200B')}), value: await __formatText(${JSON.stringify(sd.value || '\u200B')}), inline: Boolean(${!!sd.inline}) });\n`;
        } else if (sub.type === 'embed_media') {
          if (sd.thumbnail) out += `${indent}      __embed.setThumbnail(await __formatText(${JSON.stringify(sd.thumbnail)}));\n`;
          if (sd.image) out += `${indent}      __embed.setImage(await __formatText(${JSON.stringify(sd.image)}));\n`;
        } else if (sub.type === 'embed_banner') {
          out += `${indent}      const __bi = __safeUrl(await __formatText(${JSON.stringify(sd.image || '')})); if (__bi) __embed.setImage(__bi);\n`;
        } else if (sub.type === 'embed_footer') {
          out += `${indent}      __embed.setFooter({ text: await __formatText(${JSON.stringify(sd.text || '\u200B')}), iconURL: await __formatText(${JSON.stringify(sd.iconUrl || '')}) || undefined });\n`;
        } else if (sub.type === 'embed_timestamp') {
          out += `${indent}      __embed.setTimestamp();\n`;
        }
        k++;
      }
      out += `${indent}      if (!__hasEmbedBody) __embed.setDescription('\\u200B');\n`;
      out += `${indent}      const __dmOpts = { embeds: [__embed] };\n`;
      if (cd.content) out += `${indent}      __dmOpts.content = await __formatText(${JSON.stringify(cd.content)});\n`;
      out += `${indent}      await __dmUser.send(__dmOpts).catch(() => null);\n`;
      out += `${indent}    }\n`;
      j = k;
    } else {
      break;
    }
  }

  out += `${indent}  }\n`;
  out += `${indent}}\n`;
  return { code: out, nextIndex: j - 1 };
}

function compileBlock(actions, indent, isEvent) {
  let out = '';
  for (let i = 0; i < (actions || []).length; i++) {
    const a = actions[i];
    let res = null;
    if (a.type === 'send_role_buttons') {
      res = compileButtonPanelContainer(actions, i, indent, isEvent);
      if (res) { out += res.code + '\n'; i = res.nextIndex; }
    } else if (a.type === 'create_embed') {
      res = compileEmbedContainer(actions, i, indent, isEvent);
      if (res) { out += res.code + '\n'; i = res.nextIndex; }
    } else if (a.type === 'send_dm') {
      res = compileDmContainer(actions, i, indent);
      if (res) { out += res.code + '\n'; i = res.nextIndex; }
    } else if (a.type === 'send_dropdown_menu') {
      res = compileDropdownPanelContainer(actions, i, indent, isEvent);
      if (res) { out += res.code + '\n'; i = res.nextIndex; }
    } else {
      res = compileExtraAction(a, indent, isEvent);
      if (res) out += res + '\n';
    }
  }
  return out;
}

function compileExtraAction(a, indent, isEvent) {
  const d = a.data || {};
  switch (a.type) {
    case 'create_ticket_channel': {
      const chType = String(d.channelType || 'text').toLowerCase() === 'voice' ? 'ChannelType.GuildVoice' : 'ChannelType.GuildText';
      const staffIds = String(d.staffRoleIds || '').split(',').map((s) => s.trim()).filter(Boolean);
      let out = `${indent}{\n`;
      out += `${indent}  const __name = (await __formatText(${JSON.stringify(d.channelName || 'ticket-{target.name}')})).toLowerCase().replace(/[^a-z0-9-_]/g, '-').slice(0, 90) || 'ticket';\n`;
      out += `${indent}  const __catId = await __formatText(${JSON.stringify(d.categoryId || '')}) || undefined;\n`;
      out += `${indent}  const __uid = lastAffectedUserId || targetUserId || executorMember?.id;\n`;
      out += `${indent}  const __overwrites = [];\n`;
      out += `${indent}  if (guild?.roles?.everyone) __overwrites.push({ id: guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] });\n`;
      out += `${indent}  if (__uid) __overwrites.push({ id: __uid, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.Connect, PermissionFlagsBits.Speak] });\n`;
      out += `${indent}  if (client?.user?.id) __overwrites.push({ id: client.user.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ManageChannels] });\n`;
      out += `${indent}  for (const __rid of ${JSON.stringify(staffIds)}) {\n`;
      out += `${indent}    if (guild?.roles?.cache?.has(__rid)) __overwrites.push({ id: __rid, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.Connect, PermissionFlagsBits.Speak] });\n`;
      out += `${indent}  }\n`;
      out += `${indent}  if (guild) {\n`;
      out += `${indent}    const __created = await guild.channels.create({ name: __name, type: ${chType}, parent: __catId, topic: await __formatText(${JSON.stringify(d.topic || '')}) || undefined, permissionOverwrites: __overwrites }).catch(() => null);\n`;
      out += `${indent}    if (__created) resolvedOptions['created_channel_id'] = __created.id;\n`;
      out += `${indent}  }\n`;
      out += `${indent}}\n`;
      return out;
    }
      case 'db_lookup_row': {
      const tbl = String(d.table || 'users').replace(/[^a-zA-Z0-9_]/g, '');
      const col = String(d.matchColumn || 'discord_id').replace(/[^a-zA-Z0-9_]/g, '');
      const nfTpl = d.notFoundMsg || 'No matching record was found in the database.';
      let out = `${indent}{\n`;
      if (!isEvent) {
        out += `${indent}  if (typeof interaction !== 'undefined' && interaction && !interaction.deferred && !interaction.replied) await interaction.deferReply().catch(() => null);\n`;
      }
      out += `${indent}  const __mVal = await __formatText(${JSON.stringify(d.matchValue || '{target.id}')});\n`;
      out += `${indent}  const __res = await dbMiddleware.query(\`SELECT * FROM \\\`${tbl}\\\` WHERE \\\`${col}\\\` = ? LIMIT 1\`, [__mVal]);\n`;
      out += `${indent}  const __row = (Array.isArray(__res?.rows) && __res.rows.length > 0) ? __res.rows[0] : null;\n`;
      out += `${indent}  if (!__row) {\n`;
      if (!isEvent) {
        out += `${indent}    const __nf = await __formatText(${JSON.stringify(nfTpl)});\n`;
        out += `${indent}    if (typeof interaction !== 'undefined' && interaction) {\n`;
        out += `${indent}      if (interaction.deferred || interaction.replied) await interaction.editReply({ content: __nf }).catch(() => null);\n`;
        out += `${indent}      else await (interaction.deferred && !interaction.replied ? interaction.editReply : interaction.reply).call(interaction, { content: __nf, flags: MessageFlags.Ephemeral }).catch(() => null);\n`;
        out += `${indent}    } else if (message) await message.reply(__nf).catch(() => null);\n`;
      }
      out += `${indent}    return;\n`;
      out += `${indent}  }\n`;
      out += `${indent}  const __cacheUid = lastAffectedUserId || targetUserId || executorMember?.id || __mVal;\n`;
      out += `${indent}  __dbRowCache[\`${tbl}:\${__cacheUid}\`] = __row;\n`;

      out += `${indent}  for (const [__k, __v] of Object.entries(__row)) {\n`;
      out += `${indent}    resolvedOptions[\`database.${tbl}.\${__k}\`] = (__v !== null && __v !== undefined) ? String(__v) : 'None';\n`;
      out += `${indent}  }\n`;
      out += `${indent}}\n`;
      return out;
    }
    case 'delete_channel': {
      const delayMs = (Number(d.delaySeconds) || 0) * 1000;
      let out = `${indent}{\n`;
      out += `${indent}  const __chId = await __formatText(${JSON.stringify(d.channelId || '')}) || ${isEvent ? 'message?.channelId || arg1?.channelId' : 'interaction?.channelId || message?.channelId'};\n`;
      out += `${indent}  const __ch = __chId ? (guild?.channels?.cache?.get(__chId) || client?.channels?.cache?.get(__chId)) : null;\n`;
      if (delayMs > 0) out += `${indent}  await new Promise((r) => setTimeout(r, ${delayMs}));\n`;
      out += `${indent}  if (__ch && __ch.delete) await __ch.delete().catch(() => null);\n`;
      out += `${indent}}\n`;
      return out;
    }
    case 'rename_channel': {
      let out = `${indent}{\n`;
      out += `${indent}  const __chId = await __formatText(${JSON.stringify(d.channelId || '')}) || ${isEvent ? 'message?.channelId' : 'interaction?.channelId || message?.channelId'};\n`;
      out += `${indent}  const __ch = __chId ? (guild?.channels?.cache?.get(__chId) || client?.channels?.cache?.get(__chId)) : null;\n`;
      out += `${indent}  const __newName = await __formatText(${JSON.stringify(d.newName || '')});\n`;
      out += `${indent}  if (__ch && __ch.setName && __newName) await __ch.setName(__newName).catch(() => null);\n`;
      out += `${indent}}\n`;
      return out;
    }
    case 'set_slowmode': {
      const secs = Math.max(0, Math.min(21600, Number(d.seconds) || 0));
      let out = `${indent}{\n`;
      out += `${indent}  const __chId = await __formatText(${JSON.stringify(d.channelId || '')}) || ${isEvent ? 'message?.channelId' : 'interaction?.channelId || message?.channelId'};\n`;
      out += `${indent}  const __ch = __chId ? (guild?.channels?.cache?.get(__chId) || client?.channels?.cache?.get(__chId)) : null;\n`;
      out += `${indent}  if (__ch && __ch.setRateLimitPerUser) await __ch.setRateLimitPerUser(${secs}).catch(() => null);\n`;
      out += `${indent}}\n`;
      return out;
    }
    case 'create_thread': {
      const archive = [60, 1440, 4320, 10080].includes(Number(d.autoArchiveMinutes)) ? Number(d.autoArchiveMinutes) : 1440;
      let out = `${indent}{\n`;
      out += `${indent}  const __chId = await __formatText(${JSON.stringify(d.channelId || '')}) || ${isEvent ? 'message?.channelId' : 'interaction?.channelId || message?.channelId'};\n`;
      out += `${indent}  const __ch = __chId ? (guild?.channels?.cache?.get(__chId) || client?.channels?.cache?.get(__chId)) : null;\n`;
      out += `${indent}  const __tName = (await __formatText(${JSON.stringify(d.threadName || 'Discussion')})).slice(0, 100);\n`;
      out += `${indent}  if (__ch && __ch.threads?.create) {\n`;
      out += `${indent}    const __th = await __ch.threads.create({ name: __tName, autoArchiveDuration: ${archive} }).catch(() => null);\n`;
      out += `${indent}    if (__th) resolvedOptions['created_thread_id'] = __th.id;\n`;
      out += `${indent}  }\n`;
      out += `${indent}}\n`;
      return out;
    }
    case 'delete_trigger_message': {
      return `${indent}if (message && message.deletable) await message.delete().catch(() => null);\n`;
    }
    case 'add_reactions': {
      const emojis = String(d.emojis || '').split(',').map((s) => s.trim()).filter(Boolean);
      let out = `${indent}{\n`;
      out += `${indent}  const __targetMsg = message || (typeof interaction !== 'undefined' && interaction?.replied ? await interaction.fetchReply().catch(() => null) : null);\n`;
      out += `${indent}  if (__targetMsg && __targetMsg.react) {\n`;
      out += `${indent}    for (const __em of ${JSON.stringify(emojis)}) await __targetMsg.react(__em).catch(() => null);\n`;
      out += `${indent}  }\n`;
      out += `${indent}}\n`;
      return out;
    }
    case 'set_bot_status': {
      const status = String(d.status || 'online').toLowerCase();
      const actType = String(d.activityType || 'Playing').toLowerCase();
      const actMap = { playing: 'ActivityType.Playing', watching: 'ActivityType.Watching', listening: 'ActivityType.Listening', competing: 'ActivityType.Competing' };
      let out = `${indent}if (client?.user) {\n`;
      out += `${indent}  const __actText = await __formatText(${JSON.stringify(d.activityText || '')});\n`;
      out += `${indent}  client.user.setPresence({ status: ${JSON.stringify(status)}, activities: __actText ? [{ name: __actText, type: ${actMap[actType] || 'ActivityType.Playing'} }] : [] });\n`;
      out += `${indent}}\n`;
      return out;
    }
    case 'console_log': {
      return `${indent}console.log('[Bot Log]: ' + await __formatText(${JSON.stringify(d.text || '')}));\n`;
    }
    case 'pin_message': {
      let out = `${indent}{\n`;
      out += `${indent}  const __targetMsg = message || (typeof interaction !== 'undefined' && interaction?.replied ? await interaction.fetchReply().catch(() => null) : null);\n`;
      out += `${indent}  if (__targetMsg && __targetMsg.pin) await __targetMsg.pin().catch(() => null);\n`;
      out += `${indent}}\n`;
      return out;
    }
    case 'send_webhook': {
      let out = `${indent}{\n`;
      out += `${indent}  const __url = await __formatText(${JSON.stringify(d.webhookUrl || '')});\n`;
      out += `${indent}  if (__url) {\n`;
      out += `${indent}    const __wh = new WebhookClient({ url: __url });\n`;
      out += `${indent}    const __whOpts = {};\n`;
      if (d.username) out += `${indent}    __whOpts.username = await __formatText(${JSON.stringify(d.username)});\n`;
      if (d.avatarUrl) out += `${indent}    __whOpts.avatarURL = await __formatText(${JSON.stringify(d.avatarUrl)});\n`;
      if (d.title) {
        out += `${indent}    const __eb = new EmbedBuilder().setColor(${JSON.stringify(d.color || '#2b82d9')}).setTitle(await __formatText(${JSON.stringify(d.title)})).setDescription(await __formatText(${JSON.stringify(d.message || '')}) || '\\u200B').setTimestamp();\n`;
        out += `${indent}    __whOpts.embeds = [__eb];\n`;
      } else {
        out += `${indent}    __whOpts.content = await __formatText(${JSON.stringify(d.message || '')});\n`;
      }
      out += `${indent}    await __wh.send(__whOpts).catch(() => null);\n`;
      out += `${indent}  }\n`;
      out += `${indent}}\n`;
      return out;
    }
    case 'move_voice_member': {
      let out = `${indent}{\n`;
      out += `${indent}  const __vcId = await __formatText(${JSON.stringify(d.channelId || '')});\n`;
      out += `${indent}  const __m = (lastAffectedUserId && guild ? await guild.members.fetch(lastAffectedUserId).catch(() => null) : null) || executorMember;\n`;
      out += `${indent}  if (__m && __m.voice?.channel && __vcId) await __m.voice.setChannel(__vcId).catch(() => null);\n`;
      out += `${indent}}\n`;
      return out;
    }
    case 'disconnect_voice_member': {
      let out = `${indent}{\n`;
      out += `${indent}  const __m = (lastAffectedUserId && guild ? await guild.members.fetch(lastAffectedUserId).catch(() => null) : null) || executorMember;\n`;
      out += `${indent}  if (__m && __m.voice?.channel) await __m.voice.disconnect().catch(() => null);\n`;
      out += `${indent}}\n`;
      return out;
    }
    case 'voice_mute_deafen': {
      const mVal = String(d.mute || 'skip').trim().toLowerCase();
      const dVal = String(d.deafen || 'skip').trim().toLowerCase();
      let out = `${indent}{\n`;
      out += `${indent}  const __m = (lastAffectedUserId && guild ? await guild.members.fetch(lastAffectedUserId).catch(() => null) : null) || executorMember;\n`;
      out += `${indent}  if (__m && __m.voice?.channel) {\n`;
      if (mVal === 'true' || mVal === 'false') out += `${indent}    await __m.voice.setMute(${mVal === 'true'}).catch(() => null);\n`;
      if (dVal === 'true' || dVal === 'false') out += `${indent}    await __m.voice.setDeaf(${dVal === 'true'}).catch(() => null);\n`;
      out += `${indent}  }\n`;
      out += `${indent}}\n`;
      return out;
    }
    case 'temp_role': {
      let out = `${indent}{\n`;
      out += `${indent}  const __rawRole = await __formatText(${JSON.stringify(d.roleId || '')});\n`;
      out += `${indent}  const __rId = __rawRole.replace(/[<@&>]/g, '').trim() || targetRoleId;\n`;
      out += `${indent}  const __rawDur = (await __formatText(${JSON.stringify(d.duration || '10m')})).trim();\n`;
      out += `${indent}  const __dm = __rawDur.match(/^(\\d+(?:\\.\\d+)?)\\s*(s|sec|secs|second|seconds|m|min|mins|minute|minutes|h|hr|hrs|hour|hours|d|day|days|w|wk|week|weeks)?$/i);\n`;
      out += `${indent}  const __dNum = __dm ? parseFloat(__dm[1]) : 10;\n`;
      out += `${indent}  const __dUnit = (__dm?.[2] || 'm').toLowerCase();\n`;
      out += `${indent}  const __dMult = __dUnit.startsWith('s') ? 1000 : __dUnit.startsWith('h') ? 3600000 : __dUnit.startsWith('d') ? 86400000 : __dUnit.startsWith('w') ? 604800000 : 60000;\n`;
      out += `${indent}  const __ms = Math.max(1000, Math.round(__dNum * __dMult));\n`;
      out += `${indent}  lastAffectedRoleId = __rId;\n`;
      out += `${indent}  const __m = (lastAffectedUserId && guild ? await guild.members.fetch(lastAffectedUserId).catch(() => null) : null) || executorMember;\n`;
      out += `${indent}  if (__m && __rId) {\n`;
      out += `${indent}    await __m.roles.add(__rId).catch(() => null);\n`;
      out += `${indent}    setTimeout(async () => {\n`;
      out += `${indent}      const __fresh = await guild.members.fetch(__m.id).catch(() => null);\n`;
      out += `${indent}      if (__fresh && __fresh.roles.cache.has(__rId)) await __fresh.roles.remove(__rId, 'Temporary role expired').catch(() => null);\n`;
      out += `${indent}    }, __ms);\n`;
      out += `${indent}  }\n`;
      out += `${indent}}\n`;
      return out;
    }
    case 'create_role': {
      let out = `${indent}if (guild) {\n`;
      out += `${indent}  const __r = await guild.roles.create({ name: await __formatText(${JSON.stringify(d.roleName || 'New Role')}), color: ${JSON.stringify(d.color || '#2b82d9')}, hoist: ${Boolean(d.hoist)}, mentionable: ${Boolean(d.mentionable)} }).catch(() => null);\n`;
      out += `${indent}  if (__r) { resolvedOptions['created_role_id'] = __r.id; lastAffectedRoleId = __r.id; }\n`;
      out += `${indent}}\n`;
      return out;
    }
    case 'delete_role': {
      let out = `${indent}{\n`;
      out += `${indent}  const __rId = await __formatText(${JSON.stringify(d.roleId || '')});\n`;
      out += `${indent}  const __r = __rId && guild ? (guild.roles.cache.get(__rId) || await guild.roles.fetch(__rId).catch(() => null)) : null;\n`;
      out += `${indent}  if (__r) await __r.delete().catch(() => null);\n`;
      out += `${indent}}\n`;
      return out;
    }
    case 'set_variable': {
      const vName = String(d.varName || '').trim();
      if (!vName) return '';
      return `${indent}resolvedOptions[${JSON.stringify(vName)}] = await __formatText(${JSON.stringify(d.value || '')});\n`;
    }
    case 'math_operation': {
      const vName = String(d.varName || 'result').trim();
      const op = String(d.operation || 'add').trim().toLowerCase();
      let out = `${indent}{\n`;
      out += `${indent}  const __a = parseFloat(await __formatText(${JSON.stringify(d.num1 || '0')})) || 0;\n`;
      out += `${indent}  const __b = parseFloat(await __formatText(${JSON.stringify(d.num2 || '0')})) || 0;\n`;
      out += `${indent}  let __res = 0;\n`;
      if (op === 'subtract') out += `${indent}  __res = __a - __b;\n`;
      else if (op === 'multiply') out += `${indent}  __res = __a * __b;\n`;
      else if (op === 'divide') out += `${indent}  __res = __b !== 0 ? (__a / __b) : 0;\n`;
      else if (op === 'random') out += `${indent}  __res = Math.floor(Math.random() * (Math.max(__a, __b) - Math.min(__a, __b) + 1)) + Math.min(__a, __b);\n`;
      else out += `${indent}  __res = __a + __b;\n`;
      out += `${indent}  resolvedOptions[${JSON.stringify(vName)}] = String(__res);\n`;
      out += `${indent}}\n`;
      return out;
    }
    case 'if_condition': {
      const op = String(d.operator || 'equals').trim().toLowerCase();
      const thenChildren = Array.isArray(d.children) ? d.children : (Array.isArray(a.children) ? a.children : []);
      const elseChildren = Array.isArray(d.elseChildren) ? d.elseChildren : (Array.isArray(a.elseChildren) ? a.elseChildren : []);
      const thenCode = compileBlock(thenChildren, `${indent}  `, isEvent);
      const elseCode = compileBlock(elseChildren, `${indent}  `, isEvent);
      let out = `${indent}{\n`;
      out += `${indent}  const __l = await __formatText(${JSON.stringify(d.leftValue || '')});\n`;
      out += `${indent}  const __r = await __formatText(${JSON.stringify(d.rightValue || '')});\n`;
      out += `${indent}  let __pass = false;\n`;
      if (op === 'not_equals') out += `${indent}  __pass = __l !== __r;\n`;
      else if (op === 'contains') out += `${indent}  __pass = __l.toLowerCase().includes(__r.toLowerCase());\n`;
      else if (op === 'greater_than') out += `${indent}  __pass = (parseFloat(__l) || 0) > (parseFloat(__r) || 0);\n`;
      else if (op === 'less_than') out += `${indent}  __pass = (parseFloat(__l) || 0) < (parseFloat(__r) || 0);\n`;
      else out += `${indent}  __pass = __l === __r;\n`;
      out += `${indent}  if (__pass) {\n`;
      if (thenCode) out += thenCode;
      out += `${indent}  } else {\n`;
      if (elseCode) out += elseCode;
      out += `${indent}  }\n`;
      if (!thenCode && !elseCode && !isEvent && d.failMessage) {
        out += `${indent}    const __fMsg = await __formatText(${JSON.stringify(d.failMessage)});\n`;
        out += `${indent}    if (typeof interaction !== 'undefined' && interaction) await (interaction.deferred && !interaction.replied ? interaction.editReply : interaction.reply).call(interaction, { content: __fMsg, flags: MessageFlags.Ephemeral }).catch(() => null);\n`;
        out += `${indent}    else if (message) await message.reply(__fMsg).catch(() => null);\n`;
      }
      out += `${indent}}\n`;
      return out;
    }
    case 'guild_check': {
      let out = `${indent}{\n`;
      out += `${indent}  const __allowedGuilds = String(await __formatText(${JSON.stringify(d.guildIds || '')})).split(',').map(s => s.trim()).filter(Boolean);\n`;
      out += `${indent}  if (!guild || !__allowedGuilds.includes(guild.id)) {\n`;
      if (!isEvent && d.errorMsg) {
        out += `${indent}    const __gcMsg = await __formatText(${JSON.stringify(d.errorMsg)});\n`;
        out += `${indent}    if (typeof interaction !== 'undefined' && interaction) await (interaction.deferred && !interaction.replied ? interaction.editReply : interaction.reply).call(interaction, { content: __gcMsg, flags: MessageFlags.Ephemeral }).catch(() => null);\n`;
        out += `${indent}    else if (message) await message.reply(__gcMsg).catch(() => null);\n`;
      }
      out += `${indent}    return;\n`;
      out += `${indent}  }\n`;
      out += `${indent}}\n`;
      return out;
    }
    case 'cooldown_check': {
      const secs = Math.max(1, Number(d.seconds) || 10);
      const msg = d.cooldownMsg || 'Please wait {remaining}s before using this command again.';
      let out = `${indent}{\n`;
      out += `${indent}  const __cdKey = \`cooldown:\${module.exports.name}:\${executorMember?.id || 'global'}\`;\n`;
      out += `${indent}  const __expires = Number(dbMiddleware.get('cooldowns', __cdKey, '0')) || 0;\n`;
      out += `${indent}  if (Date.now() < __expires) {\n`;
      out += `${indent}    resolvedOptions['remaining'] = String(Math.ceil((__expires - Date.now()) / 1000));\n`;
      out += `${indent}    const __cdText = await __formatText(${JSON.stringify(msg)});\n`;
      out += `${indent}    if (typeof interaction !== 'undefined' && interaction) await (interaction.deferred && !interaction.replied ? interaction.editReply : interaction.reply).call(interaction, { content: __cdText, flags: MessageFlags.Ephemeral }).catch(() => null);\n`;
      out += `${indent}    else if (message) await message.reply(__cdText).catch(() => null);\n`;
      out += `${indent}    return;\n`;
      out += `${indent}  }\n`;
      out += `${indent}  dbMiddleware.set('cooldowns', __cdKey, String(Date.now() + ${secs * 1000}), 'set');\n`;
      out += `${indent}}\n`;
      return out;
    }
    case 'send_role_buttons': {
      let out = `${indent}{\n`;
      out += `${indent}  const __rawBtns = String(${JSON.stringify(d.buttons || '')}).split(',').map(s => s.trim()).filter(Boolean);\n`;
      out += `${indent}  const __rows = [];\n`;
      out += `${indent}  let __row = new ActionRowBuilder();\n`;
      out += `${indent}  const __styleMap = { primary: ButtonStyle.Primary, blue: ButtonStyle.Primary, secondary: ButtonStyle.Secondary, gray: ButtonStyle.Secondary, grey: ButtonStyle.Secondary, success: ButtonStyle.Success, green: ButtonStyle.Success, danger: ButtonStyle.Danger, red: ButtonStyle.Danger };\n`;
      out += `${indent}  __rawBtns.forEach((entry, idx) => {\n`;
      out += `${indent}    const [lbl, rId, st] = entry.split(':').map(x => x.trim());\n`;
      out += `${indent}    if (!lbl || !rId) return;\n`;
      out += `${indent}    if (__row.components.length >= 5) { __rows.push(__row); __row = new ActionRowBuilder(); }\n`;
      out += `${indent}    __row.addComponents(new ButtonBuilder().setCustomId(\`dbm_role_btn:\${rId}:\${idx}\`).setLabel(await __formatText(lbl)).setStyle(__styleMap[(st || 'primary').toLowerCase()] || ButtonStyle.Primary));\n`;
      out += `${indent}  });\n`;
      out += `${indent}  if (__row.components.length > 0) __rows.push(__row);\n`;
      out += `${indent}  const __panelTitle = await __formatText(${JSON.stringify(d.title || '')});\n`;
      out += `${indent}  const __embed = new EmbedBuilder().setColor(${JSON.stringify(d.color || '#2b82d9')});\n`;
      out += `${indent}  if (__panelTitle) __embed.setTitle(__panelTitle);\n`;
      out += `${indent}  __embed.setDescription(await __formatText(${JSON.stringify(d.message || 'Click a button below to toggle your roles.')}));\n`;
      out += `${indent}  const __payload = { embeds: [__embed], components: __rows };\n`;
      out += `${indent}  const __chId = await __formatText(${JSON.stringify(d.channelId || '')});\n`;
      out += `${indent}  if (__chId) {\n`;
      out += `${indent}    const __ch = guild?.channels?.cache?.get(__chId) || client?.channels?.cache?.get(__chId) || await client?.channels?.fetch(__chId).catch(() => null);\n`;
      out += `${indent}    if (__ch && __ch.send) {\n`;
      out += `${indent}      let __alreadyExists = false;\n`;
      out += `${indent}      if (__ch.messages?.fetch) {\n`;
      out += `${indent}        const __recent = await __ch.messages.fetch({ limit: 30 }).catch(() => null);\n`;
      out += `${indent}        if (__recent) {\n`;
      out += `${indent}          __alreadyExists = __recent.some((m) => m.author?.id === client.user?.id && Array.isArray(m.components) && m.components.some((r) => r.components?.some((c) => c.customId?.startsWith('dbm_role_btn:'))) && (!__panelTitle || m.embeds?.[0]?.title === __panelTitle));\n`;
      out += `${indent}        }\n`;
      out += `${indent}      }\n`;
      out += `${indent}      if (!__alreadyExists) await __ch.send(__payload).catch(() => null);\n`;
      out += `${indent}    }\n`;
      out += `${indent}  }\n`;
      out += `${indent}}\n`;
      return out;
    }
    case 'send_role_dropdown': {
      let out = `${indent}{\n`;
      out += `${indent}  const __rawOpts = String(${JSON.stringify(d.options || '')}).split(',').map(s => s.trim()).filter(Boolean);\n`;
      out += `${indent}  const __menuOpts = __rawOpts.map((entry, idx) => {\n`;
      out += `${indent}    const [lbl, rId, desc] = entry.split(':').map(x => x.trim());\n`;
      out += `${indent}    if (!lbl || !rId) return null;\n`;
      out += `${indent}    const o = { label: (await __formatText(lbl)).slice(0, 100), value: \`\${rId}:\${idx}\` };\n`;
      out += `${indent}    if (desc) o.description = (await __formatText(desc)).slice(0, 100);\n`;
      out += `${indent}    return o;\n`;
      out += `${indent}  }).filter(Boolean).slice(0, 25);\n`;
      out += `${indent}  const __menu = new StringSelectMenuBuilder().setCustomId('dbm_role_select').setPlaceholder(await __formatText(${JSON.stringify(d.placeholder || 'Select a role...')})).setMinValues(1).setMaxValues(Math.max(1, __menuOpts.length)).addOptions(__menuOpts);\n`;
      out += `${indent}  const __row = new ActionRowBuilder().addComponents(__menu);\n`;
      out += `${indent}  const __panelTitle = await __formatText(${JSON.stringify(d.title || '')});\n`;
      out += `${indent}  const __embed = new EmbedBuilder().setColor(${JSON.stringify(d.color || '#2b82d9')});\n`;
      out += `${indent}  if (__panelTitle) __embed.setTitle(__panelTitle);\n`;
      out += `${indent}  __embed.setDescription(await __formatText(${JSON.stringify(d.message || 'Use the dropdown below to toggle your roles.')}));\n`;
      out += `${indent}  const __payload = { embeds: [__embed], components: [__row] };\n`;
      out += `${indent}  const __chId = await __formatText(${JSON.stringify(d.channelId || '')});\n`;
      out += `${indent}  if (__chId) {\n`;
      out += `${indent}    const __ch = guild?.channels?.cache?.get(__chId) || client?.channels?.cache?.get(__chId) || await client?.channels?.fetch(__chId).catch(() => null);\n`;
      out += `${indent}    if (__ch && __ch.send) {\n`;
      out += `${indent}      let __alreadyExists = false;\n`;
      out += `${indent}      if (__ch.messages?.fetch) {\n`;
      out += `${indent}        const __recent = await __ch.messages.fetch({ limit: 30 }).catch(() => null);\n`;
      out += `${indent}        if (__recent) {\n`;
      out += `${indent}          __alreadyExists = __recent.some((m) => m.author?.id === client.user?.id && Array.isArray(m.components) && m.components.some((r) => r.components?.some((c) => c.customId === 'dbm_role_select')) && (!__panelTitle || m.embeds?.[0]?.title === __panelTitle));\n`;
      out += `${indent}        }\n`;
      out += `${indent}      }\n`;
      out += `${indent}      if (!__alreadyExists) await __ch.send(__payload).catch(() => null);\n`;
      out += `${indent}    }\n`;
      out += `${indent}  }\n`;
      out += `${indent}}\n`;
      return out;
    }
    case 'strip_roles': {
      let out = `${indent}{\n`;
      out += `${indent}  const __m = (lastAffectedUserId && guild ? await guild.members.fetch(lastAffectedUserId).catch(() => null) : null) || executorMember;\n`;
      out += `${indent}  const __reason = await __formatText(${JSON.stringify(d.reason || 'Roles stripped by staff')});\n`;
      out += `${indent}  if (__m && guild) {\n`;
      out += `${indent}    const __botHighest = guild.members?.me?.roles?.highest?.position ?? 999;\n`;
      out += `${indent}    const __removable = __m.roles.cache.filter((r) => r.id !== guild.id && !r.managed && r.position < __botHighest);\n`;
      out += `${indent}    if (__removable.size > 0) await __m.roles.remove(__removable, __reason).catch(() => null);\n`;
      out += `${indent}  }\n`;
      out += `${indent}}\n`;
      return out;
    }
    case 'store_variable': {
      const scope = String(d.scope || 'temp');
      const vName = String(d.varName || '').trim();
      const op = String(d.operation || 'set');
      if (!vName) return '';
      let out = `${indent}{\n`;
      out += `${indent}  const __rawVal = await __formatText(${JSON.stringify(d.value || '')});\n`;
      out += `${indent}  const __getCur = () => {\n`;
      if (scope === 'temp') {
        out += `${indent}    return resolvedOptions[${JSON.stringify(vName)}] ?? '';\n`;
      } else if (scope === 'server') {
        out += `${indent}    return guild ? dbMiddleware.get('server_vars', \`\${guild.id}:${vName}\`, '') : '';\n`;
      } else {
        out += `${indent}    const __uid = lastAffectedUserId || targetUserId || executorMember?.id || '';\n`;
        out += `${indent}    return (guild && __uid) ? dbMiddleware.get('user_vars', \`\${guild.id}:\${__uid}:${vName}\`, '') : '';\n`;
      }
      out += `${indent}  };\n`;
      out += `${indent}  let __nextVal = __rawVal;\n`;
      if (op === 'add') out += `${indent}  __nextVal = String((parseFloat(__getCur()) || 0) + (parseFloat(__rawVal) || 0));\n`;
      else if (op === 'subtract') out += `${indent}  __nextVal = String((parseFloat(__getCur()) || 0) - (parseFloat(__rawVal) || 0));\n`;
      else if (op === 'multiply') out += `${indent}  __nextVal = String((parseFloat(__getCur()) || 0) * (parseFloat(__rawVal) || 0));\n`;
      else if (op === 'append') out += `${indent}  __nextVal = String(__getCur() || '') + String(__rawVal || '');\n`;
      if (scope === 'temp') {
        out += `${indent}  resolvedOptions[${JSON.stringify(vName)}] = __nextVal;\n`;
      } else if (scope === 'server') {
        out += `${indent}  if (guild) dbMiddleware.set('server_vars', \`\${guild.id}:${vName}\`, __nextVal, 'set');\n`;
      } else {
        out += `${indent}  const __uid = lastAffectedUserId || targetUserId || executorMember?.id || '';\n`;
        out += `${indent}  if (guild && __uid) dbMiddleware.set('user_vars', \`\${guild.id}:\${__uid}:${vName}\`, __nextVal, 'set');\n`;
      }
      out += `${indent}}\n`;
      return out;
    }
    case 'load_variable': {
      const scope = String(d.scope || 'user');
      const vName = String(d.varName || '').trim();
      const saveAs = String(d.saveAs || vName || 'loaded_var').trim();
      if (!vName) return '';
      let out = `${indent}{\n`;
      out += `${indent}  const __def = await __formatText(${JSON.stringify(d.defaultValue || '')});\n`;
      if (scope === 'server') {
        out += `${indent}  resolvedOptions[${JSON.stringify(saveAs)}] = guild ? dbMiddleware.get('server_vars', \`\${guild.id}:${vName}\`, __def) : __def;\n`;
      } else {
        out += `${indent}  const __uid = lastAffectedUserId || targetUserId || executorMember?.id || '';\n`;
        out += `${indent}  resolvedOptions[${JSON.stringify(saveAs)}] = (guild && __uid) ? dbMiddleware.get('user_vars', \`\${guild.id}:\${__uid}:${vName}\`, __def) : __def;\n`;
      }
      out += `${indent}}\n`;
      return out;
    }
    case 'check_variable': {
      const op = String(d.operator || 'equals');
      const thenChildren = Array.isArray(d.children) ? d.children : (Array.isArray(a.children) ? a.children : []);
      const elseChildren = Array.isArray(d.elseChildren) ? d.elseChildren : (Array.isArray(a.elseChildren) ? a.elseChildren : []);
      const thenCode = compileBlock(thenChildren, `${indent}  `, isEvent);
      const elseCode = compileBlock(elseChildren, `${indent}  `, isEvent);
      let out = `${indent}{\n`;
      out += `${indent}  const __l = await __formatText(${JSON.stringify(d.leftValue || '')});\n`;
      out += `${indent}  const __r = await __formatText(${JSON.stringify(d.rightValue || '')});\n`;
      out += `${indent}  let __ok = false;\n`;
      if (op === 'not_equals') out += `${indent}  __ok = __l !== __r;\n`;
      else if (op === 'greater_than') out += `${indent}  __ok = (parseFloat(__l) || 0) > (parseFloat(__r) || 0);\n`;
      else if (op === 'greater_or_equal') out += `${indent}  __ok = (parseFloat(__l) || 0) >= (parseFloat(__r) || 0);\n`;
      else if (op === 'less_than') out += `${indent}  __ok = (parseFloat(__l) || 0) < (parseFloat(__r) || 0);\n`;
      else if (op === 'less_or_equal') out += `${indent}  __ok = (parseFloat(__l) || 0) <= (parseFloat(__r) || 0);\n`;
      else if (op === 'contains') out += `${indent}  __ok = __l.toLowerCase().includes(__r.toLowerCase());\n`;
      else if (op === 'is_empty') out += `${indent}  __ok = __l.trim() === '';\n`;
      else out += `${indent}  __ok = __l === __r;\n`;
      out += `${indent}  if (__ok) {\n`;
      if (thenCode) out += thenCode;
      out += `${indent}  } else {\n`;
      if (elseCode) out += elseCode;
      if (!thenCode && !elseCode && !isEvent && d.failMessage) {
        out += `${indent}    const __fMsg = await __formatText(${JSON.stringify(d.failMessage)});\n`;
        out += `${indent}    if (typeof interaction !== 'undefined' && interaction && !interaction.replied && !interaction.deferred) await (interaction.deferred && !interaction.replied ? interaction.editReply : interaction.reply).call(interaction, { content: __fMsg, flags: MessageFlags.Ephemeral }).catch(() => null);\n`;
        out += `${indent}    else if (message) await message.reply(__fMsg).catch(() => null);\n`;
      }
      out += `${indent}  }\n`;
      out += `${indent}}\n`;
      return out;
    }
    case 'delete_variable': {
      const scope = String(d.scope || 'user');
      const vName = String(d.varName || '').trim();
      if (!vName) return '';
      if (scope === 'temp') return `${indent}delete resolvedOptions[${JSON.stringify(vName)}];\n`;
      if (scope === 'server') return `${indent}if (guild) dbMiddleware.delete('server_vars', \`\${guild.id}:${vName}\`);\n`;
      return `${indent}{ const __uid = lastAffectedUserId || targetUserId || executorMember?.id || ''; if (guild && __uid) dbMiddleware.delete('user_vars', \`\${guild.id}:\${__uid}:${vName}\`); }\n`;
    }
    case 'db_export_table': {
      const tbl = String(d.table || 'user_vars').trim();
      const chId = String(d.channelId || '').trim();
      const saveAs = String(d.saveAs || '').trim();
      let out = `${indent}{\n`;
      out += `${indent}  const __fs = require('fs');\n`;
      out += `${indent}  const __path = require('path');\n`;
      out += `${indent}  const __dbFile = __path.join(__dirname, '..', 'data', 'database.json');\n`;
      out += `${indent}  let __tableObj = {};\n`;
      out += `${indent}  if (__fs.existsSync(__dbFile)) {\n`;
      out += `${indent}    try { const __all = JSON.parse(__fs.readFileSync(__dbFile, 'utf8')); __tableObj = __all[${JSON.stringify(tbl)}] || {}; } catch (_) {}\n`;
      out += `${indent}  }\n`;
      out += `${indent}  const __jsonStr = JSON.stringify(__tableObj, null, 2);\n`;
      if (saveAs) out += `${indent}  resolvedOptions[${JSON.stringify(saveAs)}] = __jsonStr.slice(0, 1900);\n`;
      if (chId) {
        out += `${indent}  const __targetCh = await __formatText(${JSON.stringify(chId)});\n`;
        out += `${indent}  const __ch = guild?.channels?.cache?.get(__targetCh) || client?.channels?.cache?.get(__targetCh);\n`;
        out += `${indent}  if (__ch && __ch.send) {\n`;
        out += `${indent}    await __ch.send({ content: \`**Database Export (\`${JSON.stringify(tbl)}\`)**\`, files: [{ attachment: Buffer.from(__jsonStr, 'utf8'), name: \`${tbl}_backup.json\` }] }).catch(() => null);\n`;
        out += `${indent}  }\n`;
      }
      out += `${indent}}\n`;
      return out;
    }
    case 'http_request': {
      const method = String(d.method || 'GET').toUpperCase();
      const saveAs = String(d.saveAs || 'api_result').trim();
      const jsonPath = String(d.jsonPath || '').trim();
      let out = `${indent}{\n`;
      out += `${indent}  const __url = await __formatText(${JSON.stringify(d.url || '')});\n`;
      out += `${indent}  if (__url) {\n`;
      out += `${indent}    let __hdrs = { 'User-Agent': 'DiscordBotStudio/1.0' };\n`;
      if (d.headers) {
        out += `${indent}    try { Object.assign(__hdrs, JSON.parse(await __formatText(${JSON.stringify(d.headers)}))); } catch (_) {}\n`;
      }
      out += `${indent}    const __fetchOpts = { method: ${JSON.stringify(method)}, headers: __hdrs };\n`;
      if (d.body && method !== 'GET') {
        out += `${indent}    __fetchOpts.body = await __formatText(${JSON.stringify(d.body)});\n`;
        out += `${indent}    if (!__hdrs['Content-Type']) __hdrs['Content-Type'] = 'application/json';\n`;
      }
      out += `${indent}    const __resp = await fetch(__url, __fetchOpts).catch(() => null);\n`;
      out += `${indent}    if (__resp) {\n`;
      out += `${indent}      const __rawTxt = await __resp.text().catch(() => '');\n`;
      out += `${indent}      let __extracted = __rawTxt;\n`;
      if (jsonPath) {
        out += `${indent}      try {\n`;
        out += `${indent}        let __cur = JSON.parse(__rawTxt);\n`;
        out += `${indent}        for (const __seg of ${JSON.stringify(jsonPath)}.split('.')) { if (__cur != null) __cur = __cur[__seg]; }\n`;
        out += `${indent}        __extracted = typeof __cur === 'object' ? JSON.stringify(__cur) : String(__cur ?? '');\n`;
        out += `${indent}      } catch (_) {}\n`;
      }
      out += `${indent}      resolvedOptions[${JSON.stringify(saveAs)}] = String(__extracted);\n`;
      out += `${indent}      try {\n`;
      out += `${indent}        const __apiObj = JSON.parse(__rawTxt);\n`;
      out += `${indent}        if (__apiObj && typeof __apiObj === 'object') {\n`;
      out += `${indent}          const __apiFlatten = (obj, prefix) => {\n`;
      out += `${indent}            for (const [k, v] of Object.entries(obj)) {\n`;
      out += `${indent}              const __key = prefix ? \`\${prefix}.${k}\` : k;\n`;
      out += `${indent}              resolvedOptions[\`_api\${__key}\`] = v === null || typeof v !== 'object' ? String(v ?? '') : JSON.stringify(v);\n`;
      out += `${indent}              if (v && typeof v === 'object') __apiFlatten(v, __key);\n`;
      out += `${indent}            }\n`;
      out += `${indent}          };\n`;
      out += `${indent}          __apiFlatten(__apiObj, '');\n`;
      out += `${indent}        }\n`;
      out += `${indent}      } catch (_) {}\n`;
      out += `${indent}    }\n`;
      out += `${indent}  }\n`;
      out += `${indent}}\n`;
      return out;
    }
    case 'fetch_other_server': {
      let out = `${indent}{\n`;
      out += `${indent}  const __gid = await __formatText(${JSON.stringify(d.guildId || '')});\n`;
      out += `${indent}  const __lg = __gid ? (client.guilds.cache.get(__gid) || await client.guilds.fetch(__gid).catch(() => null)) : null;\n`;
      out += `${indent}  if (__lg) {\n`;
      out += `${indent}    resolvedOptions['__linked_name'] = __lg.name || '';\n`;
      out += `${indent}    resolvedOptions['__linked_id'] = __lg.id || '';\n`;
      out += `${indent}    resolvedOptions['__linked_members'] = String(__lg.memberCount || 0);\n`;
      out += `${indent}    resolvedOptions['__linked_boosts'] = String(__lg.premiumSubscriptionCount || 0);\n`;
      out += `${indent}    resolvedOptions['__linked_icon'] = __lg.iconURL?.({ dynamic: true }) || '';\n`;
      out += `${indent}    resolvedOptions['__linked_owner'] = __lg.ownerId ? \`<@\${__lg.ownerId}>\` : '';\n`;
      out += `${indent}    const __chkUid = lastAffectedUserId || targetUserId || executorMember?.id || '';\n`;
      out += `${indent}    const __inLinked = __chkUid ? await __lg.members.fetch(__chkUid).then(() => 'Yes').catch(() => 'No') : 'No';\n`;
      out += `${indent}    resolvedOptions['__linked_has_member'] = __inLinked;\n`;
      out += `${indent}  }\n`;
      out += `${indent}}\n`;
      return out;
    }
    case 'show_modal': {
      const mTitle = JSON.stringify(d.title || 'Modal Form');
      const mId = JSON.stringify(d.customId || 'dbm_modal');
      const inputs = [
        { label: d.input1Label, ph: d.input1Placeholder, id: 'field_1' },
        { label: d.input2Label, ph: d.input2Placeholder, id: 'field_2' },
        { label: d.input3Label, ph: d.input3Placeholder, id: 'field_3' },
        { label: d.input4Label, ph: d.input4Placeholder, id: 'field_4' },
        { label: d.input5Label, ph: d.input5Placeholder, id: 'field_5' }
      ].filter((x) => x.label);
      if (!inputs.length) return '';
      let out = `${indent}{\n`;
      out += `${indent}  const { ModalBuilder, TextInputBuilder, TextInputStyle } = require('discord.js');\n`;
      out += `${indent}  if (typeof interaction !== 'undefined' && interaction && interaction.showModal && !interaction.replied && !interaction.deferred) {\n`;
      out += `${indent}    const __modal = new ModalBuilder().setCustomId(await __formatText(${mId})).setTitle((await __formatText(${mTitle})).slice(0, 45));\n`;
      for (const inp of inputs) {
        out += `${indent}    __modal.addComponents(new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId(${JSON.stringify(inp.id)}).setLabel((await __formatText(${JSON.stringify(inp.label)})).slice(0, 45)).setPlaceholder((await __formatText(${JSON.stringify(inp.ph || '')})).slice(0, 100)).setStyle(TextInputStyle.Short).setRequired(false)));\n`;
      }
      out += `${indent}    await interaction.showModal(__modal).catch(() => null);\n`;
      out += `${indent}  }\n`;
      out += `${indent}}\n`;
      return out;
    }
    case 'edit_bot_message':
    case 'edit_event_message': {
      let out = `${indent}{\n`;
      out += `${indent}  const __chId = await __formatText(${JSON.stringify(d.channelId || '')}) || interaction?.channelId || message?.channelId;\n`;
      out += `${indent}  const __msgId = await __formatText(${JSON.stringify(d.messageId || '')}) || message?.id;\n`;
      out += `${indent}  const __ch = __chId ? (guild?.channels?.cache?.get(__chId) || client?.channels?.cache?.get(__chId)) : null;\n`;
      out += `${indent}  const __newTxt = await __formatText(${JSON.stringify(d.newText || '')});\n`;
      out += `${indent}  if (__ch && __msgId && __newTxt) {\n`;
      out += `${indent}    const __m = await __ch.messages.fetch(__msgId).catch(() => null);\n`;
      out += `${indent}    if (__m && __m.author?.id === client.user?.id) await __m.edit({ content: __newTxt }).catch(() => null);\n`;
      out += `${indent}  }\n`;
      out += `${indent}}\n`;
      return out;
    }
    case 'delete_bot_reply': {
      const secs = Math.max(1, Number(d.seconds) || 5);
      let out = `${indent}setTimeout(async () => {\n`;
      out += `${indent}  if (typeof interaction !== 'undefined' && interaction?.replied) await interaction.deleteReply().catch(() => null);\n`;
      out += `${indent}}, ${secs * 1000});\n`;
      return out;
    }
    case 'delete_message_by_id': {
      let out = `${indent}{\n`;
      out += `${indent}  const __chId = await __formatText(${JSON.stringify(d.channelId || '')}) || interaction?.channelId || message?.channelId;\n`;
      out += `${indent}  const __msgId = await __formatText(${JSON.stringify(d.messageId || '')});\n`;
      out += `${indent}  const __ch = __chId ? (guild?.channels?.cache?.get(__chId) || client?.channels?.cache?.get(__chId)) : null;\n`;
      out += `${indent}  if (__ch && __msgId) {\n`;
      out += `${indent}    const __m = await __ch.messages.fetch(__msgId).catch(() => null);\n`;
      out += `${indent}    if (__m && __m.deletable) await __m.delete().catch(() => null);\n`;
      out += `${indent}  }\n`;
      out += `${indent}}\n`;
      return out;
    }
    case 'clone_channel': {
      let out = `${indent}{\n`;
      out += `${indent}  const __chId = await __formatText(${JSON.stringify(d.channelId || '')}) || interaction?.channelId || message?.channelId;\n`;
      out += `${indent}  const __src = __chId ? (guild?.channels?.cache?.get(__chId) || client?.channels?.cache?.get(__chId)) : null;\n`;
      out += `${indent}  if (__src && __src.clone) {\n`;
      out += `${indent}    const __cloned = await __src.clone({ reason: await __formatText(${JSON.stringify(d.reason || 'Cloned channel')}) }).catch(() => null);\n`;
      out += `${indent}    if (__cloned) resolvedOptions['created_channel_id'] = __cloned.id;\n`;
      out += `${indent}  }\n`;
      out += `${indent}}\n`;
      return out;
    }
    case 'create_category': {
      let out = `${indent}if (guild) {\n`;
      out += `${indent}  const __cat = await guild.channels.create({ name: await __formatText(${JSON.stringify(d.name || 'New Category')}), type: ChannelType.GuildCategory, reason: await __formatText(${JSON.stringify(d.reason || '')}) || undefined }).catch(() => null);\n`;
      out += `${indent}  if (__cat) resolvedOptions['created_category_id'] = __cat.id;\n`;
      out += `${indent}}\n`;
      return out;
    }
    case 'move_channel_category': {
      let out = `${indent}{\n`;
      out += `${indent}  const __chId = await __formatText(${JSON.stringify(d.channelId || '')}) || interaction?.channelId || message?.channelId;\n`;
      out += `${indent}  const __catId = await __formatText(${JSON.stringify(d.categoryId || '')});\n`;
      out += `${indent}  const __ch = __chId ? guild?.channels?.cache?.get(__chId) : null;\n`;
      out += `${indent}  if (__ch && __catId && __ch.setParent) await __ch.setParent(__catId).catch(() => null);\n`;
      out += `${indent}}\n`;
      return out;
    }
    case 'set_channel_permissions': {
      const allowList = String(d.permissions || '').split(',').map((s) => s.trim()).filter(Boolean);
      const denyList = String(d.denyPermissions || '').split(',').map((s) => s.trim()).filter(Boolean);
      let out = `${indent}{\n`;
      out += `${indent}  const __chId = await __formatText(${JSON.stringify(d.channelId || '')}) || interaction?.channelId || message?.channelId;\n`;
      out += `${indent}  const __tid = await __formatText(${JSON.stringify(d.targetId || '')});\n`;
      out += `${indent}  const __ch = __chId ? guild?.channels?.cache?.get(__chId) : null;\n`;
      out += `${indent}  if (__ch && __ch.permissionOverwrites && __tid) {\n`;
      out += `${indent}    const __perms = {};\n`;
      for (const p of allowList) out += `${indent}    if (PermissionFlagsBits[${JSON.stringify(p)}] !== undefined) __perms[${JSON.stringify(p)}] = true;\n`;
      for (const p of denyList) out += `${indent}    if (PermissionFlagsBits[${JSON.stringify(p)}] !== undefined) __perms[${JSON.stringify(p)}] = false;\n`;
      out += `${indent}    await __ch.permissionOverwrites.edit(__tid, __perms).catch(() => null);\n`;
      out += `${indent}  }\n`;
      out += `${indent}}\n`;
      return out;
    }
    case 'create_invite': {
      const maxUses = Number(d.maxUses) || 0;
      const maxAge = (Number(d.maxAgeHours) || 0) * 3600;
      let out = `${indent}{\n`;
      out += `${indent}  const __chId = await __formatText(${JSON.stringify(d.channelId || '')}) || interaction?.channelId || message?.channelId;\n`;
      out += `${indent}  const __ch = __chId ? guild?.channels?.cache?.get(__chId) : null;\n`;
      out += `${indent}  if (__ch && __ch.createInvite) {\n`;
      out += `${indent}    const __inv = await __ch.createInvite({ maxUses: ${maxUses}, maxAge: ${maxAge}, temporary: ${Boolean(d.temporary)} }).catch(() => null);\n`;
      out += `${indent}    if (__inv) resolvedOptions['invite_url'] = __inv.url;\n`;
      out += `${indent}  }\n`;
      out += `${indent}}\n`;
      return out;
    }
    case 'create_scheduled_event': {
      let out = `${indent}if (guild) {\n`;
      out += `${indent}  const __rawStart = await __formatText(${JSON.stringify(d.startTime || '')});\n`;
      out += `${indent}  const __startDate = (!__rawStart || /^\\d+$/.test(__rawStart)) ? new Date(Date.now() + (Number(__rawStart || 60) * 60000)) : new Date(__rawStart);\n`;
      out += `${indent}  const __vcId = await __formatText(${JSON.stringify(d.channelId || '')}) || undefined;\n`;
      out += `${indent}  await guild.scheduledEvents.create({\n`;
      out += `${indent}    name: await __formatText(${JSON.stringify(d.name || 'Server Event')}),\n`;
      out += `${indent}    description: await __formatText(${JSON.stringify(d.description || '')}) || undefined,\n`;
      out += `${indent}    scheduledStartTime: __startDate,\n`;
      out += `${indent}    scheduledEndTime: __vcId ? undefined : new Date(__startDate.getTime() + 7200000),\n`;
      out += `${indent}    privacyLevel: 2,\n`;
      out += `${indent}    entityType: __vcId ? 2 : 3,\n`;
      out += `${indent}    channel: __vcId,\n`;
      out += `${indent}    entityMetadata: __vcId ? undefined : { location: await __formatText(${JSON.stringify(d.externalLocation || 'Discord')}) }\n`;
      out += `${indent}  }).catch(() => null);\n`;
      out += `${indent}}\n`;
      return out;
    }
    case 'edit_role': {
      let out = `${indent}{\n`;
      out += `${indent}  const __rId = await __formatText(${JSON.stringify(d.roleId || '')});\n`;
      out += `${indent}  const __r = (__rId && guild) ? (guild.roles.cache.get(__rId) || await guild.roles.fetch(__rId).catch(() => null)) : null;\n`;
      out += `${indent}  if (__r) {\n`;
      out += `${indent}    const __upd = {};\n`;
      if (d.newName) out += `${indent}    __upd.name = await __formatText(${JSON.stringify(d.newName)});\n`;
      if (d.color) out += `${indent}    __upd.color = await __formatText(${JSON.stringify(d.color)});\n`;
      out += `${indent}    __upd.hoist = ${Boolean(d.hoist)};\n`;
      out += `${indent}    __upd.mentionable = ${Boolean(d.mentionable)};\n`;
      out += `${indent}    await __r.edit(__upd).catch(() => null);\n`;
      out += `${indent}  }\n`;
      out += `${indent}}\n`;
      return out;
    }
    case 'role_all_members': {
      const tType = String(d.targetType || 'humans');
      const op = String(d.operation || 'add') === 'remove' ? 'remove' : 'add';
      let out = `${indent}{\n`;
      out += `${indent}  const __rId = await __formatText(${JSON.stringify(d.roleId || '')});\n`;
      out += `${indent}  if (guild && __rId) {\n`;
      out += `${indent}    const __all = await guild.members.fetch().catch(() => guild.members.cache);\n`;
      out += `${indent}    for (const [, __m] of __all) {\n`;
      if (tType === 'humans') out += `${indent}      if (__m.user.bot) continue;\n`;
      else if (tType === 'bots') out += `${indent}      if (!__m.user.bot) continue;\n`;
      out += `${indent}      await __m.roles.${op}(__rId).catch(() => null);\n`;
      out += `${indent}    }\n`;
      out += `${indent}  }\n`;
      out += `${indent}}\n`;
      return out;
    }
    case 'move_all_voice': {
      let out = `${indent}{\n`;
      out += `${indent}  const __fromId = await __formatText(${JSON.stringify(d.fromChannelId || '')});\n`;
      out += `${indent}  const __toId = await __formatText(${JSON.stringify(d.toChannelId || '')});\n`;
      out += `${indent}  const __fromCh = __fromId ? guild?.channels?.cache?.get(__fromId) : null;\n`;
      out += `${indent}  if (__fromCh?.members && __toId) {\n`;
      out += `${indent}    for (const [, __m] of __fromCh.members) await __m.voice.setChannel(__toId).catch(() => null);\n`;
      out += `${indent}  }\n`;
      out += `${indent}}\n`;
      return out;
    }
    case 'fetch_audit_log': {
      let out = `${indent}if (guild) {\n`;
      out += `${indent}  const { AuditLogEvent } = require('discord.js');\n`;
      out += `${indent}  const __tMap = { MEMBER_BAN_ADD: AuditLogEvent.MemberBanAdd, MEMBER_KICK: AuditLogEvent.MemberKick, MESSAGE_DELETE: AuditLogEvent.MessageDelete };\n`;
      out += `${indent}  const __logs = await guild.fetchAuditLogs({ type: __tMap[${JSON.stringify(d.actionType || 'MEMBER_BAN_ADD')}] || AuditLogEvent.MemberBanAdd, limit: 1 }).catch(() => null);\n`;
      out += `${indent}  const __entry = __logs?.entries?.first();\n`;
      out += `${indent}  if (__entry) {\n`;
      out += `${indent}    resolvedOptions['audit_moderator'] = __entry.executor?.id ? \`<@\${__entry.executor.id}>\` : 'Unknown';\n`;
      out += `${indent}    resolvedOptions['audit_reason'] = __entry.reason || 'No reason provided';\n`;
      out += `${indent}  }\n`;
      out += `${indent}}\n`;
      return out;
    }
    case 'text_transform': {
      const op = String(d.operation || 'uppercase');
      let out = `${indent}{\n`;
      out += `${indent}  const __inp = await __formatText(${JSON.stringify(d.inputText || '')});\n`;
      if (op === 'lowercase') out += `${indent}  resolvedOptions['result'] = __inp.toLowerCase();\n`;
      else if (op === 'trim') out += `${indent}  resolvedOptions['result'] = __inp.trim();\n`;
      else if (op === 'length') out += `${indent}  resolvedOptions['result'] = String(__inp.length);\n`;
      else if (op === 'replace') out += `${indent}  resolvedOptions['result'] = __inp.split(await __formatText(${JSON.stringify(d.replaceFrom || '')})).join(await __formatText(${JSON.stringify(d.replaceTo || '')}));\n`;
      else if (op === 'substring') out += `${indent}  resolvedOptions['result'] = __inp.slice(${Number(d.startIndex) || 0}, ${Number(d.endIndex) || 9999});\n`;
      else out += `${indent}  resolvedOptions['result'] = __inp.toUpperCase();\n`;
      out += `${indent}}\n`;
      return out;
    }
    case 'random_choice': {
      let out = `${indent}{\n`;
      out += `${indent}  const __opts = (await __formatText(${JSON.stringify(d.options || '')})).split(',').map(s => s.trim()).filter(Boolean);\n`;
      out += `${indent}  resolvedOptions['choice'] = __opts.length ? __opts[Math.floor(Math.random() * __opts.length)] : '';\n`;
      out += `${indent}}\n`;
      return out;
    }
    case 'db_leaderboard': {
      const key = String(d.varKey || 'coins').trim();
      const topN = Math.max(1, Number(d.topN) || 10);
      let out = `${indent}if (guild) {\n`;
      out += `${indent}  const __fs = require('fs');\n`;
      out += `${indent}  const __path = require('path');\n`;
      out += `${indent}  const __dbFile = __path.join(__dirname, '..', 'data', 'database.json');\n`;
      out += `${indent}  let __uVars = {};\n`;
      out += `${indent}  if (__fs.existsSync(__dbFile)) { try { __uVars = JSON.parse(__fs.readFileSync(__dbFile, 'utf8')).user_vars || {}; } catch (_) {} }\n`;
      out += `${indent}  const __prefix = \`\${guild.id}:\`;\n`;
      out += `${indent}  const __suffix = \`:${key}\`;\n`;
      out += `${indent}  const __rows = Object.entries(__uVars).filter(([k]) => k.startsWith(__prefix) && k.endsWith(__suffix)).map(([k, v]) => ({ uid: k.slice(__prefix.length, -__suffix.length), val: Number(v) || 0 })).sort((a, b) => b.val - a.val).slice(0, ${topN});\n`;
      out += `${indent}  resolvedOptions['leaderboard'] = __rows.length ? __rows.map((r, i) => \`**#\${i + 1}** <@\${r.uid}> — **\${r.val}**\`).join('\\n') : 'No entries yet.';\n`;
      out += `${indent}}\n`;
      return out;
    }
    case 'list_manager': {
      const lName = String(d.listName || 'items').trim();
      const op = String(d.operation || 'add');
      let out = `${indent}{\n`;
      out += `${indent}  const __lKey = \`\${guild?.id || 'global'}:${lName}\`;\n`;
      out += `${indent}  const __item = await __formatText(${JSON.stringify(d.itemValue || '')});\n`;
      out += `${indent}  let __arr = dbMiddleware.get('lists', __lKey, []);\n`;
      out += `${indent}  if (!Array.isArray(__arr)) __arr = [];\n`;
      if (op === 'add') out += `${indent}  if (__item && !__arr.includes(__item)) { __arr.push(__item); dbMiddleware.set('lists', __lKey, __arr, 'set'); }\n`;
      else if (op === 'remove') out += `${indent}  __arr = __arr.filter(x => x !== __item); dbMiddleware.set('lists', __lKey, __arr, 'set');\n`;
      else if (op === 'check') out += `${indent}  resolvedOptions['list_exists'] = __arr.includes(__item) ? 'Yes' : 'No';\n`;
      else if (op === 'pick') out += `${indent}  resolvedOptions['list_winner'] = __arr.length ? String(__arr[Math.floor(Math.random() * __arr.length)]) : '';\n`;
      out += `${indent}}\n`;
      return out;
    }
    case 'automod_filter': {
      const words = String(d.bannedWords || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
      const blockInv = Boolean(d.blockInvites);
      const maxCaps = Number(d.maxCapsPercent) || 0;
      const punish = String(d.punishAction || 'delete_warn');
      let out = `${indent}if (message && !message.author?.bot) {\n`;
      out += `${indent}  const __txt = String(message.content || '');\n`;
      out += `${indent}  const __low = __txt.toLowerCase();\n`;
      out += `${indent}  let __flagged = ${JSON.stringify(words)}.some(w => __low.includes(w));\n`;
      if (blockInv) out += `${indent}  if (/(discord\\.gg\\/|discord\\.com\\/invite\\/)/i.test(__txt)) __flagged = true;\n`;
      if (maxCaps > 0) out += `${indent}  { const __letters = __txt.replace(/[^a-zA-Z]/g, ''); const __caps = __txt.replace(/[^A-Z]/g, ''); if (__letters.length >= 8 && (__caps.length / __letters.length) * 100 >= ${maxCaps}) __flagged = true; }\n`;
      out += `${indent}  if (__flagged) {\n`;
      out += `${indent}    if (message.deletable) await message.delete().catch(() => null);\n`;
      if (punish === 'kick') out += `${indent}    if (executorMember?.kickable) await executorMember.kick(await __formatText(${JSON.stringify(d.punishReason || 'Auto-Mod violation')})).catch(() => null);\n`;
      else if (punish === 'ban') out += `${indent}    if (executorMember?.bannable) await executorMember.ban({ reason: await __formatText(${JSON.stringify(d.punishReason || 'Auto-Mod violation')}) }).catch(() => null);\n`;
      out += `${indent}  } else { return; }\n`;
      out += `${indent}}\n`;
      return out;
    }
    case 'reaction_threshold': {
      const req = Math.max(1, Number(d.requiredCount) || 3);
      let out = `${indent}{\n`;
      out += `${indent}  const __cnt = arg1?.count ?? 0;\n`;
      out += `${indent}  resolvedOptions['reaction_count'] = String(__cnt);\n`;
      out += `${indent}  if (__cnt < ${req}) return;\n`;
      out += `${indent}}\n`;
      return out;
    }
    case 'check_voice_empty': {
      let out = `${indent}{\n`;
      out += `${indent}  const __vcId = await __formatText(${JSON.stringify(d.channelId || '')}) || arg1?.channelId;\n`;
      out += `${indent}  const __vc = __vcId ? guild?.channels?.cache?.get(__vcId) : null;\n`;
      out += `${indent}  if (!__vc || (__vc.members && __vc.members.size > 0)) return;\n`;
      out += `${indent}}\n`;
      return out;
    }
    case 'repeat_loop': {
      const mode = String(d.mode || 'times');
      const times = Math.max(1, Number(d.times) || 1);
      const listValues = String(d.listValues || '').split(',').map((s) => s.trim()).filter(Boolean);
      const children = Array.isArray(d.children) ? d.children : (Array.isArray(a.children) ? a.children : []);
      const bodyCode = compileBlock(children, `${indent}  `, isEvent);
      let out = `${indent}{\n`;
      if (mode === 'list') {
        out += `${indent}  const __list = ${JSON.stringify(listValues)};\n`;
        out += `${indent}  for (const __item of __list) {\n`;
        out += `${indent}    resolvedOptions['loop_item'] = __item;\n`;
        if (bodyCode) out += bodyCode;
        out += `${indent}  }\n`;
      } else {
        out += `${indent}  for (let __i = 0; __i < ${times}; __i++) {\n`;
        if (bodyCode) out += bodyCode;
        out += `${indent}  }\n`;
      }
      out += `${indent}}\n`;
      return out;
    }
    case 'channel_check': {
      let out = `${indent}{\n`;
      out += `${indent}  const __allowedCh = String(await __formatText(${JSON.stringify(d.channelIds || '')})).split(',').map(s => s.trim()).filter(Boolean);\n`;
      out += `${indent}  const __curChId = ${isEvent ? 'message?.channelId || arg1?.channelId' : 'interaction?.channelId || message?.channelId'};\n`;
      out += `${indent}  const __curCh = __curChId ? (guild?.channels?.cache?.get(__curChId) || client?.channels?.cache?.get(__curChId)) : null;\n`;
      out += `${indent}  const __parentId = __curCh?.parentId || null;\n`;
      out += `${indent}  if (!__allowedCh.includes(__curChId || '') && !__allowedCh.includes(__parentId || '')) {\n`;
      if (!isEvent && d.errorMsg) {
        out += `${indent}    const __ccMsg = await __formatText(${JSON.stringify(d.errorMsg)});\n`;
        out += `${indent}    if (typeof interaction !== 'undefined' && interaction) await (interaction.deferred && !interaction.replied ? interaction.editReply : interaction.reply).call(interaction, { content: __ccMsg, flags: MessageFlags.Ephemeral }).catch(() => null);\n`;
        out += `${indent}    else if (message) await message.reply(__ccMsg).catch(() => null);\n`;
      }
      out += `${indent}    return;\n`;
      out += `${indent}  }\n`;
      out += `${indent}}\n`;
      return out;
    }
    case 'user_check': {
      let out = `${indent}{\n`;
      out += `${indent}  const __allowedUsers = String(await __formatText(${JSON.stringify(d.userIds || '')})).split(',').map(s => s.trim()).filter(Boolean);\n`;
      out += `${indent}  const __executorId = executorMember?.id || message?.author?.id || interaction?.user?.id || '';\n`;
      out += `${indent}  if (!__allowedUsers.includes(__executorId)) {\n`;
      if (!isEvent && d.errorMsg) {
        out += `${indent}    const __ucMsg = await __formatText(${JSON.stringify(d.errorMsg)});\n`;
        out += `${indent}    if (typeof interaction !== 'undefined' && interaction) await (interaction.deferred && !interaction.replied ? interaction.editReply : interaction.reply).call(interaction, { content: __ucMsg, flags: MessageFlags.Ephemeral }).catch(() => null);\n`;
        out += `${indent}    else if (message) await message.reply(__ucMsg).catch(() => null);\n`;
      }
      out += `${indent}    return;\n`;
      out += `${indent}  }\n`;
      out += `${indent}}\n`;
      return out;
    }
    case 'defer_reply': {
      let out = `${indent}{\n`;
      out += `${indent}  if (typeof interaction !== 'undefined' && interaction && !interaction.deferred && !interaction.replied) {\n`;
      out += `${indent}    await interaction.deferReply({ flags: ${d.ephemeral ? 'MessageFlags.Ephemeral' : 'undefined' } }).catch(() => null);\n`;
      out += `${indent}  }\n`;
      out += `${indent}}\n`;
      return out;
    }
    case 'send_dm_user': {
      let out = `${indent}{\n`;
      out += `${indent}  const __dmUid = (await __formatText(${JSON.stringify(d.userId || '')})).replace(/[<@!>]/g, '').trim();\n`;
      out += `${indent}  if (__dmUid) {\n`;
      out += `${indent}    const __dmUser = await client.users.fetch(__dmUid).catch(() => null);\n`;
      out += `${indent}    if (__dmUser) {\n`;
      out += `${indent}      const __dmMsg = await __formatText(${JSON.stringify(d.message || '')});\n`;
      out += `${indent}      if (__dmMsg) await __dmUser.send(__dmMsg).catch(() => null);\n`;
      out += `${indent}    }\n`;
      out += `${indent}  }\n`;
      out += `${indent}}\n`;
      return out;
    }
    case 'save_transcript': {
      let out = `${indent}{\n`;
      out += `${indent}  const __fs = require('fs');\n`;
      out += `${indent}  const __trChId = await __formatText(${JSON.stringify(d.channelId || '')}) || ${isEvent ? 'message?.channelId' : 'interaction?.channelId || message?.channelId'};\n`;
      out += `${indent}  const __trLogChId = await __formatText(${JSON.stringify(d.logChannelId || '')});\n`;
      out += `${indent}  const __trLimit = Math.max(1, Number(d.limit) || 50);\n`;
      out += `${indent}  const __trSrcCh = __trChId ? (guild?.channels?.cache?.get(__trChId) || client?.channels?.cache?.get(__trChId)) : null;\n`;
      out += `${indent}  const __trLogCh = __trLogChId ? (guild?.channels?.cache?.get(__trLogChId) || client?.channels?.cache?.get(__trLogChId)) : null;\n`;
      out += `${indent}  if (__trSrcCh && __trSrcCh.messages?.fetch && __trLogCh && __trLogCh.send) {\n`;
      out += `${indent}    const __trMsgs = await __trSrcCh.messages.fetch({ limit: __trLimit }).catch(() => null);\n`;
      out += `${indent}    if (__trMsgs) {\n`;
      out += `${indent}      const __trLines = [...__trMsgs.values()].reverse().map(m => \`[\${new Date(m.createdTimestamp).toISOString()}] \${m.author.tag}: \${m.content}\`).join('\\n');\n`;
      out += `${indent}      await __trLogCh.send({ files: [{ attachment: Buffer.from(__trLines, 'utf8'), name: 'transcript.txt' }] }).catch(() => null);\n`;
      out += `${indent}    }\n`;
      out += `${indent}  }\n`;
      out += `${indent}}\n`;
      return out;
    }
    case 'avatar_inspect': {
      let out = `${indent}{\n`;
      out += `${indent}  const __avUid = (await __formatText(${JSON.stringify(d.userId || '')})).replace(/[<@!>]/g, '').trim() || targetUserId || executorMember?.id || interaction?.user?.id || message?.author?.id || '';\n`;
      out += `${indent}  if (__avUid) {\n`;
      out += `${indent}    const __avUser = await client.users.fetch(__avUid).catch(() => null);\n`;
      out += `${indent}    if (__avUser) {\n`;
      out += `${indent}      const __avEmbed = new EmbedBuilder().setColor(${JSON.stringify(d.color || '#2b82d9')}).setTitle(\`Avatar of \${__avUser.username}\`).setImage(__avUser.displayAvatarURL({ size: 4096, dynamic: true }));\n`;
      out += `${indent}      const __avPayload = { embeds: [__avEmbed] };\n`;
      out += `${indent}      if (typeof interaction !== 'undefined' && interaction) {\n`;
      out += `${indent}        if (interaction.deferred || interaction.replied) await interaction.followUp(__avPayload).catch(() => null);\n`;
      out += `${indent}        else await (interaction.deferred && !interaction.replied ? interaction.editReply : interaction.reply).call(interaction, __avPayload).catch(() => null);\n`;
      out += `${indent}      } else if (message) await message.reply(__avPayload).catch(() => null);\n`;
      out += `${indent}    }\n`;
      out += `${indent}  }\n`;
      out += `${indent}}\n`;
      return out;
    }
    case 'server_banner_inspect': {
      let out = `${indent}if (guild) {\n`;
      out += `${indent}  const __banner = guild.bannerURL({ size: 1024, dynamic: true }) || guild.iconURL({ size: 1024, dynamic: true });\n`;
      out += `${indent}  if (__banner) {\n`;
      out += `${indent}    const __sbEmbed = new EmbedBuilder().setColor(${JSON.stringify(d.color || '#2b82d9')}).setTitle('Server Banner / Icon').setImage(__banner).setFooter(guild.name);\n`;
      out += `${indent}    const __sbPayload = { embeds: [__sbEmbed] };\n`;
      out += `${indent}    if (typeof interaction !== 'undefined' && interaction) {\n`;
      out += `${indent}      if (interaction.deferred || interaction.replied) await interaction.followUp(__sbPayload).catch(() => null);\n`;
      out += `${indent}      else await (interaction.deferred && !interaction.replied ? interaction.editReply : interaction.reply).call(interaction, __sbPayload).catch(() => null);\n`;
      out += `${indent}    } else if (message) await message.reply(__sbPayload).catch(() => null);\n`;
      out += `${indent}  }\n`;
      out += `${indent}}\n`;
      return out;
    }
    case 'invite_list': {
      let out = `${indent}{\n`;
      out += `${indent}  const __invChId = await __formatText(${JSON.stringify(d.channelId || '')});\n`;
      out += `${indent}  const __invCh = __invChId ? (guild?.channels?.cache?.get(__invChId) || client?.channels?.cache?.get(__invChId)) : null;\n`;
      out += `${indent}  const __invites = __invCh ? await __invCh.invites.fetch().catch(() => null) : (guild ? await guild.invites.fetch().catch(() => null) : null);\n`;
      out += `${indent}  const __invList = typeof __invites?.map === 'function' ? __invites.map(i => \`\${i.code} — \${i.channel?.name || 'server'} (\${i.uses || 0} uses)\`).join('\\n') : 'No invites found.';\n`;
      out += `${indent}  resolvedOptions[${JSON.stringify(d.saveAs || 'invite_list')}] = __invList;\n`;
      out += `${indent}}\n`;
      return out;
    }
    case 'invite_delete': {
      let out = `${indent}{\n`;
      out += `${indent}  const __invCode = (await __formatText(${JSON.stringify(d.inviteCode || '')})).replace('discord.gg/', '').replace('discord.com/invite/', '').trim();\n`;
      out += `${indent}  if (__invCode && guild) await guild.invites.delete(__invCode).catch(() => null);\n`;
      out += `${indent}}\n`;
      return out;
    }
    case 'thread_join': {
      let out = `${indent}{\n`;
      out += `${indent}  const __thId = await __formatText(${JSON.stringify(d.threadId || '')}) || ${isEvent ? 'arg1?.id || message?.channelId' : 'interaction?.channelId || message?.channelId'};\n`;
      out += `${indent}  const __th = __thId ? (guild?.channels?.cache?.get(__thId) || client?.channels?.cache?.get(__thId)) : null;\n`;
      out += `${indent}  if (__th && __th.join) await __th.join().catch(() => null);\n`;
      out += `${indent}}\n`;
      return out;
    }
    case 'thread_leave': {
      let out = `${indent}{\n`;
      out += `${indent}  const __thId = await __formatText(${JSON.stringify(d.threadId || '')}) || ${isEvent ? 'arg1?.id || message?.channelId' : 'interaction?.channelId || message?.channelId'};\n`;
      out += `${indent}  const __th = __thId ? (guild?.channels?.cache?.get(__thId) || client?.channels?.cache?.get(__thId)) : null;\n`;
      out += `${indent}  if (__th && __th.leave) await __th.leave().catch(() => null);\n`;
      out += `${indent}}\n`;
      return out;
    }
    case 'thread_archive': {
      let out = `${indent}{\n`;
      out += `${indent}  const __thId = await __formatText(${JSON.stringify(d.threadId || '')}) || ${isEvent ? 'arg1?.id || message?.channelId' : 'interaction?.channelId || message?.channelId'};\n`;
      out += `${indent}  const __th = __thId ? (guild?.channels?.cache?.get(__thId) || client?.channels?.cache?.get(__thId)) : null;\n`;
      out += `${indent}  if (__th && __th.setArchived) await __th.setArchived(true).catch(() => null);\n`;
      out += `${indent}}\n`;
      return out;
    }
    case 'thread_delete': {
      let out = `${indent}{\n`;
      out += `${indent}  const __thId = await __formatText(${JSON.stringify(d.threadId || '')}) || ${isEvent ? 'arg1?.id || message?.channelId' : 'interaction?.channelId || message?.channelId'};\n`;
      out += `${indent}  const __th = __thId ? (guild?.channels?.cache?.get(__thId) || client?.channels?.cache?.get(__thId)) : null;\n`;
      out += `${indent}  if (__th && __th.delete) await __th.delete().catch(() => null);\n`;
      out += `${indent}}\n`;
      return out;
    }
    case 'forum_post_create': {
      let out = `${indent}{\n`;
      out += `${indent}  const __forumChId = await __formatText(${JSON.stringify(d.channelId || '')});\n`;
      out += `${indent}  const __forumCh = __forumChId ? (guild?.channels?.cache?.get(__forumChId) || client?.channels?.cache?.get(__forumChId)) : null;\n`;
      out += `${indent}  if (__forumCh && __forumCh.threads?.create) {\n`;
      out += `${indent}    const __tags = String(${JSON.stringify(d.tags || '')}).split(',').map(s => s.trim()).filter(Boolean);\n`;
      out += `${indent}    const __thread = await __forumCh.threads.create({\n`;
      out += `${indent}      name: (await __formatText(${JSON.stringify(d.title || 'New Post')})).slice(0, 100),\n`;
      out += `${indent}      message: { content: await __formatText(${JSON.stringify(d.message || '')}) || '\\u200B' },\n`;
      out += `${indent}      appliedTags: __tags\n`;
      out += `${indent}    }).catch(() => null);\n`;
      out += `${indent}    if (__thread) resolvedOptions['created_thread_id'] = __thread.id;\n`;
      out += `${indent}  }\n`;
      out += `${indent}}\n`;
      return out;
    }
    case 'stage_instance_create': {
      let out = `${indent}if (guild) {\n`;
      out += `${indent}  const __vcId = await __formatText(${JSON.stringify(d.channelId || '')});\n`;
      out += `${indent}  const __ch = __vcId ? guild.channels.cache.get(__vcId) : null;\n`;
      out += `${indent}  if (__ch) {\n`;
      out += `${indent}    const __priv = ${JSON.stringify(d.privacyLevel || 'GUILD_ONLY')} === 'PUBLIC' ? 1 : 2;\n`;
      out += `${indent}    await guild.stageInstances.create({\n`;
      out += `${indent}      channel: __ch,\n`;
      out += `${indent}      topic: await __formatText(${JSON.stringify(d.topic || '')}),\n`;
      out += `${indent}      privacyLevel: __priv\n`;
      out += `${indent}    }).catch(() => null);\n`;
      out += `${indent}  }\n`;
      out += `${indent}}\n`;
      return out;
    }
    case 'automod_rule_create': {
      let out = `${indent}if (guild) {\n`;
      out += `${indent}  const __kw = String(${JSON.stringify(d.keywords || '')}).split(',').map(s => s.trim()).filter(Boolean);\n`;
      out += `${indent}  const __trig = ${JSON.stringify(d.triggerType || 'KEYWORD')};\n`;
      out += `${indent}  const __act = String(${JSON.stringify(d.actions || '')}).split(',').map(s => s.trim()).filter(Boolean);\n`;
      out += `${indent}  const __dur = Math.max(1, Number(d.durationMinutes || 10)) * 60000;\n`;
      out += `${indent}  await guild.autoModerationRules.create({\n`;
      out += `${indent}    name: await __formatText(${JSON.stringify(d.ruleName || 'AutoMod Rule')}),\n`;
      out += `${indent}    eventType: ${JSON.stringify(d.eventType || 'MESSAGE_SEND')},\n`;
      out += `${indent}    triggerType: __trig,\n`;
      out += `${indent}    triggerMetadata: __trig === 'KEYWORD' ? { keyword_filter: __kw, presets: [] } : undefined,\n`;
      out += `${indent}    actions: __act.map(a => ({ type: a, ...(a === 'TIMEOUT' ? { duration_ms: __dur } : {}) })).filter(Boolean),\n`;
      out += `${indent}    enabled: true\n`;
      out += `${indent}  }).catch(() => null);\n`;
      out += `${indent}}\n`;
      return out;
    }
    case 'automod_rule_delete': {
      let out = `${indent}{\n`;
      out += `${indent}  const __ruleId = await __formatText(${JSON.stringify(d.ruleId || '')});\n`;
      out += `${indent}  if (__ruleId && guild) await guild.autoModerationRules.delete(__ruleId).catch(() => null);\n`;
      out += `${indent}}\n`;
      return out;
    }
    case 'member_search': {
      let out = `${indent}{\n`;
      out += `${indent}  const __mq = await __formatText(${JSON.stringify(d.query || '')});\n`;
      out += `${indent}  const __ml = Math.max(1, Math.min(100, Number(d.limit) || 10));\n`;
      out += `${indent}  if (guild && __mq) {\n`;
      out += `${indent}    const __results = await guild.members.search({ query: __mq, limit: __ml }).catch(() => null);\n`;
      out += `${indent}    const __resList = typeof __results?.map === 'function' ? __results.map(m => \`<@\${m.id}> (\${m.user.username})\`).join('\\n') : 'No results.';\n`;
      out += `${indent}    resolvedOptions['member_results'] = __resList;\n`;
      out += `${indent}  }\n`;
      out += `${indent}}\n`;
      return out;
    }
    case 'member_prune': {
      let out = `${indent}{\n`;
      out += `${indent}  const __pruneDays = Math.max(1, Math.min(30, Number(d.days || 7)));\n`;
      out += `${indent}  const __pruneReason = await __formatText(${JSON.stringify(d.reason || 'Inactivity prune')});\n`;
      out += `${indent}  if (guild) {\n`;
      out += `${indent}    const __pruned = await guild.members.prune({ days: __pruneDays, reason: __pruneReason }).catch(() => 0);\n`;
      out += `${indent}    resolvedOptions['pruned_count'] = String(__pruned || 0);\n`;
      out += `${indent}  }\n`;
      out += `${indent}}\n`;
      return out;
    }
    case 'xp_add': {
      let out = `${indent}{\n`;
      out += `${indent}  const __xpUid = (await __formatText(${JSON.stringify(d.userId || '')})).replace(/[<@!>]/g, '').trim() || targetUserId || executorMember?.id || '';\n`;
      out += `${indent}  const __xpAmt = Number(await __formatText(${JSON.stringify(d.xp || '0')})) || 0;\n`;
      out += `${indent}  const __xpPerLevel = 100;\n`;
      out += `${indent}  const __curXp = Number(dbMiddleware.get('user_vars', \`\${guild?.id || 'global'}:${__xpUid}:xp\`, '0')) || 0;\n`;
      out += `${indent}  const __newXp = Math.max(0, __curXp + __xpAmt);\n`;
      out += `${indent}  if (guild && __xpUid) dbMiddleware.set('user_vars', \`\${guild.id}:${__xpUid}:xp\`, String(__newXp), 'set');\n`;
      out += `${indent}  const __newLevel = Math.floor(__newXp / __xpPerLevel) + 1;\n`;
      out += `${indent}  const __oldLevel = Math.floor(__curXp / __xpPerLevel) + 1;\n`;
      out += `${indent}  resolvedOptions['xp'] = String(__newXp);\n`;
      out += `${indent}  resolvedOptions['level'] = String(__newLevel);\n`;
      out += `${indent}  resolvedOptions['xp_for_next'] = String(__newLevel * __xpPerLevel - __newXp);\n`;
      out += `${indent}  if (d.announce && __newLevel > __oldLevel) {\n`;
      out += `${indent}    const __lvChId = await __formatText(${JSON.stringify(d.channelId || '')}) || ${isEvent ? 'message?.channelId' : 'interaction?.channelId || message?.channelId'};\n`;
      out += `${indent}    const __lvMsg = \`<@\${__xpUid}> leveled up to **Level \${__newLevel}**!\`;\n`;
      out += `${indent}    const __lvCh = __lvChId ? (guild?.channels?.cache?.get(__lvChId) || client?.channels?.cache?.get(__lvChId)) : null;\n`;
      out += `${indent}    if (__lvCh && __lvCh.send) await __lvCh.send(__lvMsg).catch(() => null);\n`;
      out += `${indent}  }\n`;
      out += `${indent}}\n`;
      return out;
    }
    case 'level_check': {
      let out = `${indent}{\n`;
      out += `${indent}  const __lcUid = (await __formatText(${JSON.stringify(d.userId || '')})).replace(/[<@!>]/g, '').trim() || targetUserId || executorMember?.id || '';\n`;
      out += `${indent}  const __lcPerLevel = Math.max(1, Number(await __formatText(${JSON.stringify(d.xpPerLevel || '100')})) || 100);\n`;
      out += `${indent}  const __lcXp = Number(dbMiddleware.get('user_vars', \`\${guild?.id || 'global'}:${__lcUid}:xp\`, '0')) || 0;\n`;
      out += `${indent}  const __lcLevel = Math.floor(__lcXp / __lcPerLevel) + 1;\n`;
      out += `${indent}  resolvedOptions['xp'] = String(__lcXp);\n`;
      out += `${indent}  resolvedOptions['level'] = String(__lcLevel);\n`;
      out += `${indent}  resolvedOptions['xp_for_next'] = String(__lcLevel * __lcPerLevel - __lcXp);\n`;
      out += `${indent}}\n`;
      return out;
    }
    case 'giveaway_start': {
      let out = `${indent}{\n`;
      out += `${indent}  const __gwChId = await __formatText(${JSON.stringify(d.channelId || '')}) || ${isEvent ? 'message?.channelId' : 'interaction?.channelId || message?.channelId'};\n`;
      out += `${indent}  const __gwPrize = await __formatText(${JSON.stringify(d.prize || 'Mystery Prize')});\n`;
      out += `${indent}  const __gwDur = Math.max(1, Number(d.durationMinutes || 60)) * 60000;\n`;
      out += `${indent}  const __gwWinners = Math.max(1, Number(d.winnerCount || 1));\n`;
      out += `${indent}  const __gwCh = __gwChId ? (guild?.channels?.cache?.get(__gwChId) || client?.channels?.cache?.get(__gwChId)) : null;\n`;
      out += `${indent}  if (__gwCh && __gwCh.send) {\n`;
      out += `${indent}    const __gwEmbed = new EmbedBuilder().setColor(${JSON.stringify(d.color || '#2b82d9')}).setTitle(\`🎉 Giveaway: \${__gwPrize}\`).setDescription(\`React with 🎉 to enter! Ends <t:\${Math.floor((Date.now() + __gwDur) / 1000)}:R>.\`).setTimestamp();\n`;
      out += `${indent}    const __gwMsg = await __gwCh.send({ embeds: [__gwEmbed] }).catch(() => null);\n`;
      out += `${indent}    if (__gwMsg) {\n`;
      out += `${indent}      await __gwMsg.react('🎉').catch(() => null);\n`;
      out += `${indent}      dbMiddleware.set('giveaways', \`\${__gwMsg.id}\`, JSON.stringify({ channelId: __gwChId, prize: __gwPrize, winnerCount: __gwWinners, endTime: Date.now() + __gwDur, guildId: guild?.id, messageId: __gwMsg.id }), 'set');\n`;
      out += `${indent}      setTimeout(async () => {\n`;
      out += `${indent}        try {\n`;
      out += `${indent}          const __fresh = await __gwCh.messages.fetch(__gwMsg.id).catch(() => null);\n`;
      out += `${indent}          if (__fresh) {\n`;
      out += `${indent}            const __reaction = __fresh.reactions.cache.get('🎉');\n`;
      out += `${indent}            if (__reaction) {\n`;
      out += `${indent}              const __users = await __reaction.users.fetch().catch(() => null);\n`;
      out += `${indent}              const __participants = typeof __users?.filter === 'function' ? Array.from(__users.filter(u => !u.bot).values()) : [];\n`;
      out += `${indent}              const __winners = [];\n`;
      out += `${indent}              for (let i = 0; i < Math.min(__gwWinners, __participants.length); i++) {\n`;
      out += `${indent}                const __pick = __participants[Math.floor(Math.random() * __participants.length)];\n`;
      out += `${indent}                if (__pick && !__winners.includes(__pick)) __winners.push(__pick);\n`;
      out += `${indent}              }\n`;
      out += `${indent}              resolvedOptions['giveaway_winners'] = __winners.map(u => \`<@\${u.id}>\`).join(', ');\n`;
      out += `${indent}              await __gwCh.send(\`🎉 Giveaway ended! Winners: \${__winners.map(u => \`<@\${u.id}>\`).join(', ')}\`).catch(() => null);\n`;
      out += `${indent}            }\n`;
      out += `${indent}          }\n`;
      out += `${indent}        } catch (_) {}\n`;
      out += `${indent}      }, __gwDur);\n`;
      out += `${indent}      if (d.messageIdVar) resolvedOptions[${JSON.stringify(d.messageIdVar)}] = __gwMsg.id;\n`;
      out += `${indent}    }\n`;
      out += `${indent}  }\n`;
      out += `${indent}}\n`;
      return out;
    }
    case 'giveaway_end': {
      let out = `${indent}{\n`;
      out += `${indent}  const __gwEndMsgId = await __formatText(${JSON.stringify(d.messageId || '')});\n`;
      out += `${indent}  const __gwEndChId = await __formatText(${JSON.stringify(d.channelId || '')}) || ${isEvent ? 'message?.channelId' : 'interaction?.channelId || message?.channelId'};\n`;
      out += `${indent}  const __gwWinnersEnd = Math.max(1, Number(d.winnerCount || 1));\n`;
      out += `${indent}  if (__gwEndMsgId && __gwEndChId) {\n`;
      out += `${indent}    const __gwEndCh = guild?.channels?.cache?.get(__gwEndChId) || client?.channels?.cache?.get(__gwEndChId);\n`;
      out += `${indent}    if (__gwEndCh) {\n`;
      out += `${indent}      const __gwEndMsg = await __gwEndCh.messages.fetch(__gwEndMsgId).catch(() => null);\n`;
      out += `${indent}      if (__gwEndMsg) {\n`;
      out += `${indent}        const __reaction = __gwEndMsg.reactions.cache.get('🎉');\n`;
      out += `${indent}        if (__reaction) {\n`;
      out += `${indent}          const __users = await __reaction.users.fetch().catch(() => null);\n`;
      out += `${indent}          const __participants = typeof __users?.filter === 'function' ? Array.from(__users.filter(u => !u.bot).values()) : [];\n`;
      out += `${indent}          const __winners = [];\n`;
      out += `${indent}          for (let i = 0; i < Math.min(__gwWinnersEnd, __participants.length); i++) {\n`;
      out += `${indent}            const __pick = __participants[Math.floor(Math.random() * __participants.length)];\n`;
      out += `${indent}            if (__pick && !__winners.includes(__pick)) __winners.push(__pick);\n`;
      out += `${indent}          }\n`;
      out += `${indent}          resolvedOptions['giveaway_winners'] = __winners.map(u => \`<@\${u.id}>\`).join(', ');\n`;
      out += `${indent}          await __gwEndCh.send(\`🎉 Giveaway ended! Winners: \${__winners.map(u => \`<@\${u.id}>\`).join(', ')}\`).catch(() => null);\n`;
      out += `${indent}        }\n`;
      out += `${indent}      }\n`;
      out += `${indent}    }\n`;
      out += `${indent}  }\n`;
      out += `${indent}}\n`;
      return out;
    }
    case 'giveaway_reroll': {
      let out = `${indent}{\n`;
      out += `${indent}  const __gwRerollMsgId = await __formatText(${JSON.stringify(d.messageId || '')});\n`;
      out += `${indent}  const __gwRerollChId = await __formatText(${JSON.stringify(d.channelId || '')}) || ${isEvent ? 'message?.channelId' : 'interaction?.channelId || message?.channelId'};\n`;
      out += `${indent}  const __gwRerollWinners = Math.max(1, Number(d.winnerCount || 1));\n`;
      out += `${indent}  if (__gwRerollMsgId && __gwRerollChId) {\n`;
      out += `${indent}    const __gwRerollCh = guild?.channels?.cache?.get(__gwRerollChId) || client?.channels?.cache?.get(__gwRerollChId);\n`;
      out += `${indent}    if (__gwRerollCh) {\n`;
      out += `${indent}      const __gwRerollMsg = await __gwRerollCh.messages.fetch(__gwRerollMsgId).catch(() => null);\n`;
      out += `${indent}      if (__gwRerollMsg) {\n`;
      out += `${indent}        const __reaction = __gwRerollMsg.reactions.cache.get('🎉');\n`;
      out += `${indent}        if (__reaction) {\n`;
      out += `${indent}          const __users = await __reaction.users.fetch().catch(() => null);\n`;
      out += `${indent}          const __participants = typeof __users?.filter === 'function' ? Array.from(__users.filter(u => !u.bot).values()) : [];\n`;
      out += `${indent}          const __winners = [];\n`;
      out += `${indent}          for (let i = 0; i < Math.min(__gwRerollWinners, __participants.length); i++) {\n`;
      out += `${indent}            const __pick = __participants[Math.floor(Math.random() * __participants.length)];\n`;
      out += `${indent}            if (__pick && !__winners.includes(__pick)) __winners.push(__pick);\n`;
      out += `${indent}          }\n`;
      out += `${indent}          resolvedOptions['giveaway_winners'] = __winners.map(u => \`<@\${u.id}>\`).join(', ');\n`;
      out += `${indent}          await __gwRerollCh.send(\`🎉 Reroll! New Winners: \${__winners.map(u => \`<@\${u.id}>\`).join(', ')}\`).catch(() => null);\n`;
      out += `${indent}        }\n`;
      out += `${indent}      }\n`;
      out += `${indent}    }\n`;
      out += `${indent}  }\n`;
      out += `${indent}}\n`;
      return out;
    }
    case 'reminder_create': {
      let out = `${indent}{\n`;
      out += `${indent}  const __rmUid = (await __formatText(${JSON.stringify(d.userId || '')})).replace(/[<@!>]/g, '').trim() || targetUserId || executorMember?.id || '';\n`;
      out += `${indent}  const __rmMsg = await __formatText(${JSON.stringify(d.message || 'Reminder!')});\n`;
      out += `${indent}  const __rmDur = Math.max(1, Number(d.durationMinutes || 60)) * 60000;\n`;
      out += `${indent}  const __rmChId = await __formatText(${JSON.stringify(d.channelId || '')});\n`;
      out += `${indent}  if (__rmUid) {\n`;
      out += `${indent}    dbMiddleware.set('reminders', \`\${Date.now()}\`, JSON.stringify({ userId: __rmUid, message: __rmMsg, channelId: __rmChId, guildId: guild?.id, fireAt: Date.now() + __rmDur }), 'set');\n`;
      out += `${indent}    setTimeout(async () => {\n`;
      out += `${indent}      try {\n`;
      out += `${indent}        const __rmUser = await client.users.fetch(__rmUid).catch(() => null);\n`;
      out += `${indent}        const __rmText = \`<@\${__rmUid}> \${__rmMsg}\`;\n`;
      out += `${indent}        if (__rmChId) {\n`;
      out += `${indent}          const __rmCh = guild?.channels?.cache?.get(__rmChId) || client?.channels?.cache?.get(__rmChId);\n`;
      out += `${indent}          if (__rmCh && __rmCh.send) await __rmCh.send(__rmText).catch(() => null);\n`;
      out += `${indent}        } else if (__rmUser) {\n`;
      out += `${indent}          await __rmUser.send(__rmText).catch(() => null);\n`;
      out += `${indent}        }\n`;
      out += `${indent}      } catch (_) {}\n`;
      out += `${indent}    }, __rmDur);\n`;
      out += `${indent}  }\n`;
      out += `${indent}}\n`;
      return out;
    }
    case 'transfer_currency': {
      let out = `${indent}{\n`;
      out += `${indent}  const __tcVar = String(d.varName || 'coins');\n`;
      out += `${indent}  const __tcAmt = Number(await __formatText(${JSON.stringify(d.amount || '0')})) || 0;\n`;
      out += `${indent}  const __tcFromId = executorMember?.id || message?.author?.id || '';\n`;
      out += `${indent}  const __tcToId = targetUserId || resolvedOptions['user'] || '';\n`;
      out += `${indent}  const __tcFromXp = Number(dbMiddleware.get('user_vars', \`\${guild?.id || 'global'}:${__tcFromId}:${__tcVar}\`, '0')) || 0;\n`;
      out += `${indent}  if (__tcAmt > 0 && __tcFromXp < __tcAmt) {\n`;
      out += `${indent}    const __tcMsg = await __formatText(${JSON.stringify(d.insufficientMsg || 'Insufficient funds.')});\n`;
      if (!isEvent) {
        out += `${indent}    if (typeof interaction !== 'undefined' && interaction) await (interaction.deferred && !interaction.replied ? interaction.editReply : interaction.reply).call(interaction, { content: __tcMsg, flags: MessageFlags.Ephemeral }).catch(() => null);\n`;
        out += `${indent}    else if (message) await message.reply(__tcMsg).catch(() => null);\n`;
      }
      out += `${indent}    return;\n`;
      out += `${indent}  }\n`;
      out += `${indent}  if (__tcAmt > 0 && guild && __tcFromId && __tcToId) {\n`;
      out += `${indent}    dbMiddleware.set('user_vars', \`\${guild.id}:${__tcFromId}:${__tcVar}\`, String(__tcFromXp - __tcAmt), 'set');\n`;
      out += `${indent}    const __tcToXp = Number(dbMiddleware.get('user_vars', \`\${guild.id}:${__tcToId}:${__tcVar}\`, '0')) || 0;\n`;
      out += `${indent}    dbMiddleware.set('user_vars', \`\${guild.id}:${__tcToId}:${__tcVar}\`, String(__tcToXp + __tcAmt), 'set');\n`;
      out += `${indent}  }\n`;
      out += `${indent}}\n`;
      return out;
    }
    case 'parse_json': {
      let out = `${indent}{\n`;
      out += `${indent}  const __pjInput = await __formatText(${JSON.stringify(d.jsonInput || '')});\n`;
      out += `${indent}  const __pjPath = String(d.path || '');\n`;
      out += `${indent}  const __pjSaveAs = String(d.saveAs || 'json_result');\n`;
      out += `${indent}  try {\n`;
      out += `${indent}    const __pjObj = JSON.parse(__pjInput);\n`;
      out += `${indent}    let __pjVal = __pjObj;\n`;
      out += `${indent}    for (const __seg of __pjPath.split('.')) {\n`;
      out += `${indent}      if (__pjVal == null) break;\n`;
      out += `${indent}      __pjVal = __pjVal[__seg];\n`;
      out += `${indent}    }\n`;
      out += `${indent}    resolvedOptions[${JSON.stringify(__pjSaveAs)}] = __pjVal !== undefined && __pjVal !== null ? String(__pjVal) : '';\n`;
      out += `${indent}  } catch (_) {\n`;
      out += `${indent}    resolvedOptions[${JSON.stringify(__pjSaveAs)}] = '';\n`;
      out += `${indent}  }\n`;
      out += `${indent}}\n`;
      return out;
    }
    case 'await_confirmation': {
      let out = `${indent}{\n`;
      if (!isEvent) {
        out += `${indent}  const __acPrompt = await __formatText(${JSON.stringify(d.prompt || '')});\n`;
        out += `${indent}  const __acTimeoutMs = Math.max(5, Number(d.timeoutSeconds || 30)) * 1000;\n`;
        out += `${indent}  const __acEmbed = new EmbedBuilder().setColor(${JSON.stringify(d.color || '#2b82d9')}).setDescription(__acPrompt);\n`;
        out += `${indent}  const __acBtnRow = new ActionRowBuilder().addComponents(\n`;
        out += `${indent}    new ButtonBuilder().setCustomId('dbm_ac_confirm').setLabel(await __formatText(${JSON.stringify(d.confirmLabel || 'Confirm')})).setStyle(ButtonStyle.Success),\n`;
        out += `${indent}    new ButtonBuilder().setCustomId('dbm_ac_cancel').setLabel(await __formatText(${JSON.stringify(d.cancelLabel || 'Cancel')})).setStyle(ButtonStyle.Danger)\n`;
        out += `${indent}  );\n`;
        out += `${indent}  let __acConfirmed = false;\n`;
        out += `${indent}  let __acSentMsg = null;\n`;
        out += `${indent}  if (interaction) {\n`;
        out += `${indent}    if (interaction.deferred || interaction.replied) { const __acF = await interaction.followUp({ embeds: [__acEmbed], components: [__acBtnRow] }).catch(() => null); if (__acF) __acSentMsg = __acF; }\n`;
        out += `${indent}    else { const __acR = await (interaction.deferred && !interaction.replied ? interaction.editReply : interaction.reply).call(interaction, { embeds: [__acEmbed], components: [__acBtnRow] }).catch(() => null); if (__acR) __acSentMsg = __acR; }\n`;
        out += `${indent}  } else if (message) { const __acM = await message.channel.send({ embeds: [__acEmbed], components: [__acBtnRow] }).catch(() => null); if (__acM) __acSentMsg = __acM; }\n`;
        out += `${indent}  if (__acSentMsg) {\n`;
        out += `${indent}    await new Promise((resolve) => {\n`;
        out += `${indent}      const __acFilter = (i) => i.user.id === (executorMember?.id || message?.author?.id) && ['dbm_ac_confirm', 'dbm_ac_cancel'].includes(i.customId);\n`;
        out += `${indent}      const __acCollector = __acSentMsg.createMessageComponentCollector({ filter: __acFilter, time: __acTimeoutMs });\n`;
        out += `${indent}      __acCollector.on('collect', (i) => { if (i.customId === 'dbm_ac_confirm') { __acConfirmed = true; } __acCollector.stop(); });\n`;
        out += `${indent}      __acCollector.on('end', () => resolve());\n`;
        out += `${indent}    });\n`;
        out += `${indent}    if (!__acConfirmed) return;\n`;
        out += `${indent}  }\n`;
      }
      out += `${indent}}\n`;
      return out;
    }
    case 'await_message': {
      let out = `${indent}{\n`;
      if (!isEvent) {
        out += `${indent}  const __amPrompt = await __formatText(${JSON.stringify(d.prompt || '')});\n`;
        out += `${indent}  const __amSaveAs = String(d.saveAs || 'user_reply');\n`;
        out += `${indent}  const __amTimeoutMs = Math.max(5, Number(d.timeoutSeconds || 60)) * 1000;\n`;
        out += `${indent}  const __amEmbed = new EmbedBuilder().setColor(${JSON.stringify(d.color || '#2b82d9')}).setDescription(__amPrompt);\n`;
        out += `${indent}  let __amSentMsg = null;\n`;
        out += `${indent}  if (interaction) {\n`;
        out += `${indent}    if (interaction.deferred || interaction.replied) { const __amF = await interaction.followUp({ embeds: [__amEmbed] }).catch(() => null); if (__amF) __amSentMsg = __amF; }\n`;
        out += `${indent}    else { const __amR = await (interaction.deferred && !interaction.replied ? interaction.editReply : interaction.reply).call(interaction, { embeds: [__amEmbed] }).catch(() => null); if (__amR) __amSentMsg = __amR; }\n`;
        out += `${indent}  } else if (message) { const __amM = await message.channel.send({ embeds: [__amEmbed] }).catch(() => null); if (__amM) __amSentMsg = __amM; }\n`;
        out += `${indent}  if (__amSentMsg && __amSentMsg.channel) {\n`;
        out += `${indent}    await new Promise((resolve) => {\n`;
        out += `${indent}      const __amCollector = __amSentMsg.channel.createMessageCollector({ filter: (m) => m.author.id === (executorMember?.id || message?.author?.id), time: __amTimeoutMs, max: 1 });\n`;
        out += `${indent}      __amCollector.on('collect', (m) => { resolvedOptions[${JSON.stringify(__amSaveAs)}] = m.content; });\n`;
        out += `${indent}      __amCollector.on('end', () => resolve());\n`;
        out += `${indent}    });\n`;
        out += `${indent}  }\n`;
      }
      out += `${indent}}\n`;
      return out;
    }
    case 'embed_pagination': {
      let out = `${indent}{\n`;
      out += `${indent}  const __pgItemsRaw = String(await __formatText(${JSON.stringify(d.items || '')}));\n`;
      out += `${indent}  const __pgSep = ${JSON.stringify(d.separator || '\\n')} || '\\n';\n`;
      out += `${indent}  const __pgItems = __pgItemsRaw.split(__pgSep).map(s => s.trim()).filter(Boolean);\n`;
      out += `${indent}  const __pgPerPage = Math.max(1, Number(d.itemsPerPage || 10));\n`;
      out += `${indent}  const __pgPages = [];\n`;
      out += `${indent}  for (let __i = 0; __i < __pgItems.length; __i += __pgPerPage) __pgPages.push(__pgItems.slice(__i, __i + __pgPerPage));\n`;
      out += `${indent}  if (__pgPages.length === 0) __pgPages.push([]);\n`;
      out += `${indent}  const __pgColor = ${JSON.stringify(d.color || '#2b82d9')};\n`;
      out += `${indent}  const __pgTitle = await __formatText(${JSON.stringify(d.title || 'Paginated List')});\n`;
      out += `${indent}  const __pgTimeoutMs = Math.max(5, Number(d.timeoutSeconds || 120)) * 1000;\n`;
      out += `${indent}  let __pgPageIdx = 0;\n`;
      out += `${indent}  const __pgRenderPage = (idx) => {\n`;
      out += `${indent}    const __pgEmbed = new EmbedBuilder().setColor(__pgColor).setTitle(__pgTitle);\n`;
      out += `${indent}    const __pgLines = __pgPages[idx] || [];\n`;
      out += `${indent}    __pgEmbed.setDescription(__pgLines.length > 0 ? __pgLines.join('\\n') : 'No items to display.');\n`;
      out += `${indent}    __pgEmbed.setFooter({ text: \`Page \${idx + 1} of \${__pgPages.length}\` });\n`;
      out += `${indent}    const __pgButtons = [];\n`;
      out += `${indent}    if (__pgPages.length > 1) {\n`;
      out += `${indent}      __pgButtons.push(new ButtonBuilder().setCustomId('dbm_page_prev').setLabel('Previous').setStyle(ButtonStyle.Secondary).setDisabled(idx === 0));\n`;
      out += `${indent}      __pgButtons.push(new ButtonBuilder().setCustomId('dbm_page_indicator').setLabel(\`Page \${idx + 1} of \${__pgPages.length}\`).setStyle(ButtonStyle.Secondary).setDisabled(true));\n`;
      out += `${indent}      __pgButtons.push(new ButtonBuilder().setCustomId('dbm_page_next').setLabel('Next').setStyle(ButtonStyle.Secondary).setDisabled(idx === __pgPages.length - 1));\n`;
      out += `${indent}    }\n`;
      out += `${indent}    return { embeds: [__pgEmbed], components: __pgButtons.length > 0 ? [new ActionRowBuilder().addComponents(__pgButtons)] : [] };\n`;
      out += `${indent}  };\n`;
      out += `${indent}  const __pgPayload = __pgRenderPage(__pgPageIdx);\n`;
      out += `${indent}  const __pgChId = await __formatText(${JSON.stringify(d.channelId || '')});\n`;
      out += `${indent}  let __pgSentMsg = null;\n`;
      out += `${indent}  if (__pgChId) {\n`;
      out += `${indent}    const __pgCh = guild?.channels?.cache?.get(__pgChId) || client?.channels?.cache?.get(__pgChId) || await client?.channels?.fetch(__pgChId).catch(() => null);\n`;
      out += `${indent}    if (__pgCh && __pgCh.send) __pgSentMsg = await __pgCh.send({ ...__pgPayload, ...(${!isEvent && d.ephemeral} ? { flags: MessageFlags.Ephemeral } : {}) }).catch(() => null);\n`;
      out += `${indent}  } else if (interaction) {\n`;
      out += `${indent}    if (interaction.deferred || interaction.replied) __pgSentMsg = await interaction.followUp({ ...__pgPayload, ...(${!isEvent && d.ephemeral} ? { flags: MessageFlags.Ephemeral } : {}) }).catch(() => null);\n`;
      out += `${indent}    else __pgSentMsg = await (interaction.deferred && !interaction.replied ? interaction.editReply : interaction.reply).call(interaction, { ...__pgPayload, ...(${!isEvent && d.ephemeral} ? { flags: MessageFlags.Ephemeral } : {}) }).catch(() => null);\n`;
      out += `${indent}  } else if (message) {\n`;
      out += `${indent}    __pgSentMsg = await message.reply({ ...__pgPayload, ...(${!isEvent && d.ephemeral} ? { flags: MessageFlags.Ephemeral } : {}) }).catch(() => null);\n`;
      out += `${indent}  }\n`;
      out += `${indent}  if (__pgSentMsg && __pgPages.length > 1) {\n`;
      out += `${indent}    const __pgCollector = __pgSentMsg.createMessageComponentCollector({ filter: (i) => ${isEvent ? 'true' : `i.user.id === (executorMember?.id || message?.author?.id || interaction?.user?.id)`} && ['dbm_page_prev', 'dbm_page_next'].includes(i.customId), time: __pgTimeoutMs });\n`;
      out += `${indent}    __pgCollector.on('collect', async (i) => {\n`;
      out += `${indent}      if (i.customId === 'dbm_page_prev' && __pgPageIdx > 0) __pgPageIdx--;\n`;
      out += `${indent}      else if (i.customId === 'dbm_page_next' && __pgPageIdx < __pgPages.length - 1) __pgPageIdx++;\n`;
      out += `${indent}      await i.update(__pgRenderPage(__pgPageIdx)).catch(() => null);\n`;
      out += `${indent}    });\n`;
      out += `${indent}    __pgCollector.on('end', () => {\n`;
      out += `${indent}      try { __pgSentMsg.edit({ components: [] }).catch(() => null); } catch (_) {}\n`;
      out += `${indent}    });\n`;
      out += `${indent}  }\n`;
      out += `${indent}}\n`;
      return out;
    }
    case 'time_window_check': {
      let out = `${indent}{\n`;
      out += `${indent}  const __twTz = await __formatText(${JSON.stringify(d.timezone || '')});\n`;
      out += `${indent}  const __twNow = new Date();\n`;
      out += `${indent}  let __twCurrent = '';\n`;
      out += `${indent}  try { __twCurrent = __twNow.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: __twTz || undefined }); } catch (_) { __twCurrent = __twNow.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false }); }\n`;
      out += `${indent}  const __twParse = (t) => { const [h, m] = String(t || '0:0').split(':').map(Number); return (Number(h || 0) * 60) + Number(m || 0); };\n`;
      out += `${indent}  const __twStart = __twParse(await __formatText(${JSON.stringify(d.startTime || '00:00')}));\n`;
      out += `${indent}  const __twEnd = __twParse(await __formatText(${JSON.stringify(d.endTime || '23:59')}));\n`;
      out += `${indent}  const __twCurMin = __twParse(__twCurrent);\n`;
      out += `${indent}  const __twInWindow = __twStart <= __twEnd ? (__twCurMin >= __twStart && __twCurMin <= __twEnd) : (__twCurMin >= __twStart || __twCurMin <= __twEnd);\n`;
      out += `${indent}  if (!__twInWindow) {\n`;
      if (!isEvent && d.errorMsg) {
        out += `${indent}    const __twMsg = await __formatText(${JSON.stringify(d.errorMsg)});\n`;
        out += `${indent}    if (typeof interaction !== 'undefined' && interaction) await (interaction.deferred && !interaction.replied ? interaction.editReply : interaction.reply).call(interaction, { content: __twMsg, flags: MessageFlags.Ephemeral }).catch(() => null);\n`;
        out += `${indent}    else if (message) await message.reply(__twMsg).catch(() => null);\n`;
      }
      out += `${indent}    return;\n`;
      out += `${indent}  }\n`;
      out += `${indent}}\n`;
      return out;
    }
    case 'day_of_week_check': {
      let out = `${indent}{\n`;
      out += `${indent}  const __dwTz = await __formatText(${JSON.stringify(d.timezone || '')});\n`;
      out += `${indent}  const __dwNow = new Date();\n`;
      out += `${indent}  let __dwDay = '';\n`;
      out += `${indent}  try { __dwDay = __dwNow.toLocaleDateString('en-US', { weekday: 'long', timeZone: __dwTz || undefined }).toLowerCase(); } catch (_) { __dwDay = __dwNow.toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase(); }\n`;
      out += `${indent}  const __dwAllowed = String(await __formatText(${JSON.stringify(d.allowedDays || '')})).split(',').map(s => s.trim().toLowerCase()).filter(Boolean);\n`;
      out += `${indent}  const __dwMatch = __dwAllowed.some(day => __dwDay.startsWith(day.slice(0, 3)) || __dwDay === day);\n`;
      out += `${indent}  if (!__dwMatch) {\n`;
      if (!isEvent && d.errorMsg) {
        out += `${indent}    const __dwMsg = await __formatText(${JSON.stringify(d.errorMsg)});\n`;
        out += `${indent}    if (typeof interaction !== 'undefined' && interaction) await (interaction.deferred && !interaction.replied ? interaction.editReply : interaction.reply).call(interaction, { content: __dwMsg, flags: MessageFlags.Ephemeral }).catch(() => null);\n`;
        out += `${indent}    else if (message) await message.reply(__dwMsg).catch(() => null);\n`;
      }
      out += `${indent}    return;\n`;
      out += `${indent}  }\n`;
      out += `${indent}}\n`;
      return out;
    }
    case 'date_range_check': {
      let out = `${indent}{\n`;
      out += `${indent}  const __drNow = new Date();\n`;
      out += `${indent}  const __drYear = __drNow.getFullYear();\n`;
      out += `${indent}  const __drMonth = String(__drNow.getMonth() + 1).padStart(2, '0');\n`;
      out += `${indent}  const __drDay = String(__drNow.getDate()).padStart(2, '0');\n`;
      out += `${indent}  const __drTodayFull = \`\${__drYear}-\${__drMonth}-\${__drDay}\`;\n`;
      out += `${indent}  const __drTodayMD = \`\${__drMonth}-\${__drDay}\`;\n`;
      out += `${indent}  const __drStart = String(await __formatText(${JSON.stringify(d.startDate || '')})).trim();\n`;
      out += `${indent}  const __drEnd = String(await __formatText(${JSON.stringify(d.endDate || '')})).trim();\n`;
      out += `${indent}  const __drCmpStart = __drStart.length === 5 ? __drStart : __drTodayFull;\n`;
      out += `${indent}  const __drCmpEnd = (__drEnd.length === 5 ? __drEnd : (__drEnd || __drStart.length === 5 ? __drStart : __drTodayFull));\n`;
      out += `${indent}  const __drUseMD = __drStart.length === 5 && !__drEnd;\n`;
      out += `${indent}  const __drCompareToday = __drUseMD ? __drTodayMD : __drTodayFull;\n`;
      out += `${indent}  const __drCompareStart = __drUseMD ? __drStart : __drCmpStart;\n`;
      out += `${indent}  const __drCompareEnd = __drUseMD ? __drStart : __drCmpEnd;\n`;
      out += `${indent}  const __drInRange = __drCompareToday >= __drCompareStart && __drCompareToday <= __drCompareEnd;\n`;
      out += `${indent}  if (!__drInRange) {\n`;
      if (!isEvent && d.errorMsg) {
        out += `${indent}    const __drMsg = await __formatText(${JSON.stringify(d.errorMsg)});\n`;
        out += `${indent}    if (typeof interaction !== 'undefined' && interaction) await (interaction.deferred && !interaction.replied ? interaction.editReply : interaction.reply).call(interaction, { content: __drMsg, flags: MessageFlags.Ephemeral }).catch(() => null);\n`;
        out += `${indent}    else if (message) await message.reply(__drMsg).catch(() => null);\n`;
      }
      out += `${indent}    return;\n`;
      out += `${indent}  }\n`;
      out += `${indent}}\n`;
      return out;
    }
    case 'member_age_check': {
      let out = `${indent}{\n`;
      out += `${indent}  const __maType = ${JSON.stringify(d.checkType || 'account_age')};\n`;
      out += `${indent}  const __maMinDays = Math.max(0, Number(d.minDays || 0));\n`;
      out += `${indent}  const __maTargetUser = targetUserId ? (guild ? await guild.members.fetch(targetUserId).catch(() => null) : null) : null;\n`;
      out += `${indent}  const __maCreated = __maType === 'server_age' && __maTargetUser ? __maTargetUser.joinedTimestamp : (targetUserId ? (await client.users.fetch(targetUserId).catch(() => null))?.createdTimestamp : (executorMember?.user?.createdTimestamp || Date.now()));\n`;
      out += `${indent}  const __maAgeDays = Math.floor((Date.now() - (__maCreated || Date.now())) / (1000 * 60 * 60 * 24));\n`;
      out += `${indent}  resolvedOptions['member_age_days'] = String(__maAgeDays);\n`;
      out += `${indent}  if (__maAgeDays < __maMinDays) {\n`;
      if (!isEvent && d.errorMsg) {
        out += `${indent}    const __maMsg = await __formatText(${JSON.stringify(d.errorMsg)});\n`;
        out += `${indent}    if (typeof interaction !== 'undefined' && interaction) await (interaction.deferred && !interaction.replied ? interaction.editReply : interaction.reply).call(interaction, { content: __maMsg, flags: MessageFlags.Ephemeral }).catch(() => null);\n`;
        out += `${indent}    else if (message) await message.reply(__maMsg).catch(() => null);\n`;
      }
      out += `${indent}    return;\n`;
      out += `${indent}  }\n`;
      out += `${indent}}\n`;
      return out;
    }
    case 'time_calculator': {
      let out = `${indent}{\n`;
      out += `${indent}  const __tcDur = String(await __formatText(${JSON.stringify(d.duration || '+0s')}));\n`;
      out += `${indent}  const __tcMatch = __tcDur.match(/^([+-])(\\d+)([smhdw])$/);\n`;
      out += `${indent}  const __tcMult = { s: 1000, m: 60000, h: 3600000, d: 86400000, w: 604800000 };\n`;
      out += `${indent}  let __tcOffsetMs = 0;\n`;
      out += `${indent}  if (__tcMatch) { const __tcSign = __tcMatch[1] === '-' ? -1 : 1; const __tcVal = Number(__tcMatch[2]); const __tcUnit = __tcMatch[3]; __tcOffsetMs = __tcSign * __tcVal * (__tcMult[__tcUnit] || 0); }\n`;
      out += `${indent}  const __tcTargetUnix = Math.floor((Date.now() + __tcOffsetMs) / 1000);\n`;
      out += `${indent}  const __tcSaveAs = String(d.saveAs || 'time_calc');\n`;
      out += `${indent}  resolvedOptions[\`\${__tcSaveAs}_unix\`] = String(__tcTargetUnix);\n`;
      out += `${indent}  resolvedOptions[\`\${__tcSaveAs}_relative\`] = \`<t:\${__tcTargetUnix}:R>\`;\n`;
      out += `${indent}  resolvedOptions[\`\${__tcSaveAs}_full\`] = \`<t:\${__tcTargetUnix}:F>\`;\n`;
      out += `${indent}}\n`;
      return out;
    }
    case 'server_cooldown_check': {
      let out = `${indent}{\n`;
      out += `${indent}  const __scSeconds = Math.max(1, Number(d.seconds || 300));\n`;
      out += `${indent}  const __scKey = \`server_cd:\${guild?.id || 'global'}:\${module.exports.name || 'event'}\`;\n`;
      out += `${indent}  const __scNow = Date.now();\n`;
      out += `${indent}  const __scStored = dbMiddleware.get('cooldowns', __scKey, '0');\n`;
      out += `${indent}  const __scExpiry = Number(__scStored) || 0;\n`;
      out += `${indent}  const __scRemaining = Math.max(0, Math.ceil((__scExpiry - __scNow) / 1000));\n`;
      out += `${indent}  resolvedOptions['remaining'] = String(__scRemaining);\n`;
      out += `${indent}  if (__scRemaining > 0) {\n`;
      if (!isEvent && d.cooldownMsg) {
        out += `${indent}    const __scMsg = String(${JSON.stringify(d.cooldownMsg)}).replace('{remaining}', __scRemaining);\n`;
        out += `${indent}    const __scFormatted = await __formatText(__scMsg);\n`;
        out += `${indent}    if (typeof interaction !== 'undefined' && interaction) await (interaction.deferred && !interaction.replied ? interaction.editReply : interaction.reply).call(interaction, { content: __scFormatted, flags: MessageFlags.Ephemeral }).catch(() => null);\n`;
        out += `${indent}    else if (message) await message.reply(__scFormatted).catch(() => null);\n`;
      }
      out += `${indent}    return;\n`;
      out += `${indent}  }\n`;
      out += `${indent}  dbMiddleware.set('cooldowns', __scKey, String(__scNow + (__scSeconds * 1000)), 'set');\n`;
      out += `${indent}}\n`;
      return out;
    }
    case 'set_bot_description': {
      let out = `${indent}{\n`;
      out += `${indent}  const __desc = (await __formatText(${JSON.stringify(d.description || '')})).slice(0, 400);\n`;
      out += `${indent}  if (client?.application) {\n`;
      out += `${indent}    await client.application.edit({ description: __desc }).catch(() => null);\n`;
      out += `${indent}  } else if (client.application?.fetch) {\n`;
      out += `${indent}    await client.application.fetch().catch(() => null);\n`;
      out += `${indent}    await client.application.edit({ description: __desc }).catch(() => null);\n`;
      out += `${indent}  }\n`;
      out += `${indent}  resolvedOptions['bot_description'] = __desc;\n`;
      out += `${indent}}\n`;
      return out;
    }
      case 'ignore_bots_check': {
        code += `${indent}if (message?.author?.bot || message?.webhookId || message?.applicationId || executorMember?.user?.bot) return;\n`;
        break;
      }
    case 'custom_js': {
      const rawCode = String(d.code || '');
      let out = `${indent}{\n`;
      for (const line of rawCode.split('\n')) out += `${indent}  ${line}\n`;
      out += `${indent}}\n`;
      return out;
    }
    default:
      return '';
  }
}

function compileButtonPanelContainer(flatActions, startIndex, indent, isEvent) {
  const d = flatActions[startIndex].data || {};
  const __panelKey = `${d.title || 'panel'}${d.channelId || ''}${startIndex}`.toLowerCase().replace(/[^a-z0-9]/g, '');
  const stopTypes = new Set([
    'slash_command', 'prefix_command', 'send_role_buttons', 'ui_button',
    'guildMemberAdd', 'guildMemberRemove', 'guildMemberUpdate',
    'guildBanAdd', 'guildBanRemove', 'messageCreate', 'messageUpdate',
    'messageDelete', 'channelCreate', 'channelDelete', 'roleCreate',
    'roleDelete', 'voiceStateUpdate', 'guildBoost', 'guildBoostRemove',
    'ready', 'buttonClick', 'dropdownSelect', 'modalSubmit'
  ]);
  const buttons = [];
  const embedFields = [];
  const embedBanners = [];
  let j = startIndex + 1;

  while (j < flatActions.length && (flatActions[j].type === 'embed_field' || flatActions[j].type === 'embed_banner')) {
    if (flatActions[j].type === 'embed_field') embedFields.push(flatActions[j]);
    else embedBanners.push(flatActions[j]);
    j++;
  }

  const relaxedStop = new Set([
    'slash_command', 'prefix_command',
    'guildMemberAdd', 'guildMemberRemove', 'guildMemberUpdate',
    'guildBanAdd', 'guildBanRemove', 'messageCreate', 'messageUpdate',
    'messageDelete', 'channelCreate', 'channelDelete', 'roleCreate',
    'roleDelete', 'voiceStateUpdate', 'guildBoost', 'guildBoostRemove',
    'ready', 'buttonClick', 'dropdownSelect', 'modalSubmit'
  ]);

  while (j < flatActions.length && flatActions[j].type === 'ui_button') {
    const btnAction = flatActions[j];
    const collect = (stopSet) => {
      const arr = [];
      let k = j + 1;
      while (k < flatActions.length && !stopSet.has(flatActions[k].type)) { arr.push(flatActions[k]); k++; }
      return { arr, k };
    };
    let res = collect(stopTypes);
    let btnChildren = res.arr;
    let k = res.k;
    // A dropdown inside the button needs the full option list (all following
    // ui_dropdown_option blocks), so relax the boundary to root triggers only.
    if (btnChildren.some((c) => c.type === 'send_dropdown_menu')) {
      res = collect(relaxedStop);
      btnChildren = res.arr;
      k = res.k;
    }
    buttons.push({ btn: btnAction, children: btnChildren, idx: buttons.length });
    j = k;
  }

  let out = `${indent}{\n`;
  out += `${indent}  const __safeUrl = (u) => { const s = String(u || '').trim(); return /^https?:\\/\\//i.test(s) ? s : undefined; };\n`;
  out += `${indent}  const __styleMap = { primary: ButtonStyle.Primary, blue: ButtonStyle.Primary, secondary: ButtonStyle.Secondary, gray: ButtonStyle.Secondary, grey: ButtonStyle.Secondary, success: ButtonStyle.Success, green: ButtonStyle.Success, danger: ButtonStyle.Danger, red: ButtonStyle.Danger };\n`;
  out += `${indent}  const __rows = [];\n`;
  out += `${indent}  let __row = new ActionRowBuilder();\n`;
  out += `${indent}  client.__customButtons = client.__customButtons || new Map();\n`;

  for (const b of buttons) {
    const bd = b.btn.data || {};
    const cid = `dbm_btn_${__panelKey}_${b.idx}`;
    out += `${indent}  if (__row.components.length >= 5) { __rows.push(__row); __row = new ActionRowBuilder(); }\n`;
    out += `${indent}  {\n`;
    out += `${indent}    const __btn = new ButtonBuilder().setCustomId(${JSON.stringify(cid)}).setLabel(await __formatText(${JSON.stringify(bd.label || 'Button')})).setStyle(__styleMap[${JSON.stringify((bd.style || 'primary').toLowerCase())}] || ButtonStyle.Primary);\n`;
    if (bd.emoji) out += `${indent}    __btn.setEmoji(${JSON.stringify(bd.emoji)});\n`;
    out += `${indent}    __row.addComponents(__btn);\n`;
    out += `${indent}  }\n`;

    out += `${indent}  client.__customButtons.set(${JSON.stringify(cid)}, async (btnInteraction) => {\n`;
    out += `${indent}    const guild = btnInteraction.guild;\n`;
    out += `${indent}    const executorMember = btnInteraction.member;\n`;
    out += `${indent}    let targetUserId = btnInteraction.user.id;\n`;
    out += `${indent}    let lastAffectedUserId = targetUserId;\n`;
    out += `${indent}    let targetRoleId = null;\n`;
    out += `${indent}    let lastAffectedRoleId = null;\n`;
    out += `${indent}    const resolvedOptions = {};\n`;
    out += `${indent}    const interaction = btnInteraction;\n`;
    out += `${indent}    const message = null;\n`;
    out += `${indent}    const arg1 = btnInteraction;\n`;
    out += buildFormatTextCode(true);

    // Populate panel.* placeholders from the button's message embeds
    out += `${indent}    const __panelEmbed = btnInteraction.message?.embeds?.[0] || {};\n`;
    out += `${indent}    resolvedOptions['panel.title'] = __panelEmbed.title || '';\n`;
    out += `${indent}    resolvedOptions['panel.description'] = __panelEmbed.description || '';\n`;
    out += `${indent}    if (Array.isArray(__panelEmbed.fields)) {\n`;
    out += `${indent}      __panelEmbed.fields.forEach((f, idx) => {\n`;
    out += `${indent}        resolvedOptions[\`panel.field_\${idx + 1}\`] = f.value || '';\n`;
    out += `${indent}      });\n`;
    out += `${indent}    }\n`;

    let __hasModalOrDelete = false;
    const __hasShowModal = b.children.some((c) => c.type === 'show_modal');
    const __hasDirectReply = b.children.some((c) => c.type === 'show_modal' || c.type === 'send_dropdown_menu');

    if (!__hasDirectReply) {
      out += `${indent}    if (!btnInteraction.replied && !btnInteraction.deferred) await btnInteraction.deferUpdate().catch(() => null);\n`;
    }

    for (let ci = 0; ci < b.children.length; ci++) {
      const child = b.children[ci];
      const cd = child.data || {};
      if (child.type === 'create_embed') {
        const __ceRes = compileEmbedContainer(b.children, ci, `${indent}    `, true);
        if (__ceRes) { out += __ceRes.code + '\n'; ci = __ceRes.nextIndex; }
      } else if (child.type === 'delete_panel_message') {
        out += `${indent}    await btnInteraction.message?.delete().catch(() => null);\n`;
        __hasModalOrDelete = true;
      } else if (child.type === 'toggle_role') {
        const addTpl = cd.addMsg || cd.replyMsg || 'Added {role} to yourself!';
        const remTpl = cd.removeMsg || cd.replyMsg || 'Removed {role} from yourself!';
        out += `${indent}    {\n`;
        out += `${indent}      const __rId = await __formatText(${JSON.stringify(cd.roleId || '')});\n`;
        out += `${indent}      lastAffectedRoleId = __rId;\n`;
        out += `${indent}      if (executorMember && __rId) {\n`;
        out += `${indent}        const __hadRole = executorMember.roles.cache.has(__rId);\n`;
        out += `${indent}        if (__hadRole) await executorMember.roles.remove(__rId).catch(() => null);\n`;
        out += `${indent}        else await executorMember.roles.add(__rId).catch(() => null);\n`;
        out += `${indent}        const __replyStr = await __formatText(__hadRole ? ${JSON.stringify(remTpl)} : ${JSON.stringify(addTpl)});\n`;
        out += `${indent}        if (!btnInteraction.replied && !btnInteraction.deferred) await btnInteraction.reply({ content: __replyStr, allowedMentions: { parse: [] }, flags: MessageFlags.Ephemeral }).catch(() => null);\n`;
        out += `${indent}      }\n`;
        out += `${indent}    }\n`;
      }
    else if (child.type === 'add_role' || child.type === 'remove_role') {
        const op = child.type === 'add_role' ? 'add' : 'remove';
        out += `${indent}    {\n`;
        out += `${indent}      const __rId = await __formatText(${JSON.stringify(cd.roleId || '')});\n`;
        out += `${indent}      lastAffectedRoleId = __rId;\n`;
        out += `${indent}      if (executorMember && __rId) await executorMember.roles.${op}(__rId).catch(() => null);\n`;
        out += `${indent}    }\n`;
      } else if (child.type === 'send_message') {
        out += `${indent}    if (!btnInteraction.replied && !btnInteraction.deferred) await btnInteraction.reply({ content: await __formatText(${JSON.stringify(cd.message || '')}), flags: MessageFlags.Ephemeral }).catch(() => null);\n`;
      } else if (child.type === 'clear_panel_buttons') {
        out += `${indent}    await btnInteraction.message.edit({ components: [] }).catch(() => null);\n`;
      } else if (child.type === 'show_modal') {
        out += `${indent}    {\n`;
        out += `${indent}      const { ModalBuilder, TextInputBuilder, TextInputStyle } = require('discord.js');\n`;
        out += `${indent}      const __mTitle = (await __formatText(${JSON.stringify(cd.title || 'Modal Form')})).slice(0, 45);\n`;
        out += `${indent}      const __mId = await __formatText(${JSON.stringify(cd.customId || 'dbm_modal')});\n`;
        out += `${indent}      const __modal = new ModalBuilder().setCustomId(__mId).setTitle(__mTitle);\n`;
        out += `${indent}      const __mInputs = [\n`;
        out += `${indent}        { label: ${JSON.stringify(cd.input1Label || '')}, ph: ${JSON.stringify(cd.input1Placeholder || '')} },\n`;
        out += `${indent}        { label: ${JSON.stringify(cd.input2Label || '')}, ph: ${JSON.stringify(cd.input2Placeholder || '')} },\n`;
        out += `${indent}        { label: ${JSON.stringify(cd.input3Label || '')}, ph: ${JSON.stringify(cd.input3Placeholder || '')} },\n`;
        out += `${indent}        { label: ${JSON.stringify(cd.input4Label || '')}, ph: ${JSON.stringify(cd.input4Placeholder || '')} },\n`;
        out += `${indent}        { label: ${JSON.stringify(cd.input5Label || '')}, ph: ${JSON.stringify(cd.input5Placeholder || '')} }\n`;
        out += `${indent}      ].filter((x) => x.label);\n`;
        out += `${indent}      for (const __inp of __mInputs) {\n`;
        out += `${indent}        __modal.addComponents(new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId(\`field_\${__mInputs.indexOf(__inp) + 1}\`).setLabel((await __formatText(__inp.label)).slice(0, 45)).setPlaceholder((await __formatText(__inp.ph)).slice(0, 100)).setStyle(TextInputStyle.Short).setRequired(false)));\n`;
        out += `${indent}      }\n`;
        out += `${indent}      await btnInteraction.showModal(__modal).catch(() => null);\n`;
        out += `${indent}    }\n`;
        __hasModalOrDelete = true;
      } else if (child.type === 'send_channel_message') {
        out += `${indent}    {\n`;
        out += `${indent}      const __scChId = await __formatText(${JSON.stringify(cd.channelId || '')});\n`;
        out += `${indent}      const __scCh = __scChId ? (guild?.channels?.cache?.get(__scChId) || client?.channels?.cache?.get(__scChId)) : null;\n`;
        out += `${indent}      if (__scCh && __scCh.send) await __scCh.send({ content: await __formatText(${JSON.stringify(cd.message || '')}) }).catch(() => null);\n`;
        out += `${indent}    }\n`;
      } else if (child.type === 'send_dropdown_menu') {
        const __ddRes = compileDropdownPanelContainer(b.children, ci, `${indent}    `, true);
        if (__ddRes) { out += __ddRes.code + '\n'; ci = __ddRes.nextIndex; }
      } else {
        const __childCode = compileBlock([child], `${indent}    `, true);
        if (__childCode) out += __childCode;
      }
    }
    out += `${indent}  });\n`;
  }

  out += `${indent}  if (__row.components.length > 0) __rows.push(__row);\n`;
  out += `${indent}  const __panelTitle = await __formatText(${JSON.stringify(d.title || '')});\n`;
  out += `${indent}  const __embed = new EmbedBuilder().setColor(${JSON.stringify(d.color || '#2b82d9')});\n`;
  out += `${indent}  if (__panelTitle) __embed.setTitle(__panelTitle);\n`;
  out += `${indent}  const __panelMsgRaw = ${JSON.stringify(d.message || '')};\n`;
  out += `${indent}  const __hasPanelEmbed = ${JSON.stringify(embedFields.length > 0 || embedBanners.length > 0)};\n`;
  out += `${indent}  let __hasPanelImg = false;\n`;
  for (const __eb of embedBanners) {
    const __ebd = __eb.data || {};
    out += `${indent}  { const __bi = __safeUrl(await __formatText(${JSON.stringify(__ebd.image || '')})); if (__bi) { __embed.setImage(__bi); __hasPanelImg = true; } }\n`;
  }
  out += `${indent}  if (__panelMsgRaw) __embed.setDescription(await __formatText(__panelMsgRaw));\n`;
  out += `${indent}  else if (!__hasPanelImg && __hasPanelEmbed) __embed.setDescription('\\u200B');\n`;
  out += `${indent}  else if (!__hasPanelImg && !__hasPanelEmbed) __embed.setDescription(await __formatText('Click a button below!'));\n`;
  for (const __ef of embedFields) {
    const __efd = __ef.data || {};
    out += `${indent}  __embed.addFields({ name: (await __formatText(${JSON.stringify(__efd.name || '\\u200B')})) || '\\u200B', value: (await __formatText(${JSON.stringify(__efd.value || '\\u200B')})) || '\\u200B', inline: Boolean(${!!__efd.inline}) });\n`;
  }
  for (const __eb of embedBanners) {
    const __ebd = __eb.data || {};
    out += `${indent}  const __bi = __safeUrl(await __formatText(${JSON.stringify(__ebd.image || '')})); if (__bi) __embed.setImage(__bi);\n`;
  }
  out += `${indent}  const __payload = { embeds: [__embed], components: __rows };\n`;
  out += `${indent}  const __chId = await __formatText(${JSON.stringify(d.channelId || '')});\n`;
  out += `${indent}  const __cleanChId = String(__chId || '').replace(/[<#>]/g, '').trim();\n`;
  out += `${indent}  if (__cleanChId) {\n`;
  out += `${indent}    const __ch = guild?.channels?.cache?.get(__cleanChId) || client?.channels?.cache?.get(__cleanChId) || await client?.channels?.fetch(__cleanChId).catch(() => null);\n`;
  out += `${indent}    if (__ch && __ch.send) {\n`;
  out += `${indent}      const __sendNew = ${JSON.stringify(!!d.sendNewMessage)} || typeof modalInteraction !== 'undefined';\n`;
  out += `${indent}      if (__sendNew) {\n`;
  out += `${indent}        await __ch.send(__payload).catch(() => null);\n`;
  out += `${indent}      } else {\n`;
  out += `${indent}        let __existingMsg = null;\n`;
  out += `${indent}        if (__ch.messages?.fetch) {\n`;
  out += `${indent}          const __recent = await __ch.messages.fetch({ limit: 50 }).catch(() => null);\n`;
  out += `${indent}          const __panelPrefix = ${JSON.stringify(`dbm_btn_${__panelKey}_`)};\n`;
  out += `${indent}          if (__recent) {\n`;
  out += `${indent}            __existingMsg = __recent.find((m) => m.author?.id === client.user?.id && Array.isArray(m.components) && m.components.some((r) => r.components?.some((c) => c.customId?.startsWith(__panelPrefix) || c.customId?.startsWith('dbm_btn_'))));\n`;
  out += `${indent}          }\n`;
  out += `${indent}        }\n`;
  out += `${indent}        if (__existingMsg) await __existingMsg.edit(__payload).catch(() => null);\n`;
  out += `${indent}        else await __ch.send(__payload).catch(() => null);\n`;
  out += `${indent}      }\n`;
  out += `${indent}    }\n`;
  out += `${indent}  }
 else if (typeof interaction !== 'undefined' && interaction) {\n`;
  out += `${indent}    if (interaction.deferred || interaction.replied) await interaction.followUp(__payload);\n`;
  out += `${indent}    else await (interaction.deferred && !interaction.replied ? interaction.editReply : interaction.reply).call(interaction, __payload);\n`;
  out += `${indent}  }\n`;
  out += `${indent}}\n`;

  return { code: out, nextIndex: j - 1 };
}

function compileDropdownPanelContainer(flatActions, startIndex, indent, isEvent) {
  const d = flatActions[startIndex].data || {};
  const stopTypes = new Set([
    'slash_command', 'prefix_command', 'send_dropdown_menu', 'ui_dropdown_option',
    'guildMemberAdd', 'guildMemberRemove', 'guildMemberUpdate',
    'guildBanAdd', 'guildBanRemove', 'messageCreate', 'messageUpdate',
    'messageDelete', 'channelCreate', 'channelDelete', 'roleCreate',
    'roleDelete', 'voiceStateUpdate', 'guildBoost', 'guildBoostRemove', 'ready',
    'buttonClick', 'dropdownSelect', 'userMessageDelete'
  ]);
  const options = [];
  let j = startIndex + 1;

  while (j < flatActions.length && flatActions[j].type === 'ui_dropdown_option') {
    const optAction = flatActions[j];
    const optChildren = [];
    let k = j + 1;
    while (k < flatActions.length && !stopTypes.has(flatActions[k].type)) {
      optChildren.push(flatActions[k]);
      k++;
    }
    options.push({ opt: optAction, children: optChildren, idx: options.length });
    j = k;
  }

  let out = `${indent}{\n`;
  out += `${indent}  const __dpMenu = new StringSelectMenuBuilder().setCustomId('dbm_dp_menu_${startIndex}').setPlaceholder(await __formatText(${JSON.stringify(d.placeholder || 'Select an option...')})).setMinValues(1).setMaxValues(1);\n`;

  for (const o of options) {
    const od = o.opt.data || {};
    out += `${indent}  __dpMenu.addOptions({ label: (await __formatText(${JSON.stringify(od.label || 'Option')})).slice(0, 100), value: ${JSON.stringify(od.value || `dbm_dp_opt_${o.idx}`)}, description: (await __formatText(${JSON.stringify(od.description || '')})).slice(0, 100) });\n`;
  }

  out += `${indent}  const __dpRow = new ActionRowBuilder().addComponents(__dpMenu);\n`;
  out += `${indent}  client.__dropdownMenus = client.__dropdownMenus || new Map();\n`;

  for (const o of options) {
    const od = o.opt.data || {};
    const optKey = od.value || `dbm_dp_opt_${o.idx}`;
    out += `${indent}  const __dpHandler_${o.idx} = async (ddInteraction) => {\n`;
    out += `${indent}    const guild = ddInteraction.guild;\n`;
    out += `${indent}    const executorMember = ddInteraction.member;\n`;
    out += `${indent}    let targetUserId = ddInteraction.user.id;\n`;
    out += `${indent}    let lastAffectedUserId = targetUserId;\n`;
    out += `${indent}    let targetRoleId = null;\n`;
    out += `${indent}    let lastAffectedRoleId = null;\n`;
    out += `${indent}    const resolvedOptions = {};\n`;
    out += `${indent}    const interaction = ddInteraction;\n`;
    out += `${indent}    const message = null;\n`;
    out += `${indent}    const arg1 = ddInteraction;\n`;
    out += `${indent}    await ddInteraction.deferUpdate().catch(() => null);\n`;
    out += buildFormatTextCode(true);

    const childCode = compileBlock(o.children, `${indent}    `, isEvent);
    if (childCode) out += childCode;

    out += `${indent}    if (!ddInteraction.replied && !ddInteraction.deferred) await ddInteraction.reply({ content: 'Done!', flags: MessageFlags.Ephemeral }).catch(() => null);\n`;
    out += `${indent}  };\n`;
    out += `${indent}  client.__dropdownMenus.set(${JSON.stringify(optKey)}, __dpHandler_${o.idx});\n`;
    out += `${indent}  client.__dropdownMenus.set(${JSON.stringify(`dbm_dp_opt_${o.idx}`)}, __dpHandler_${o.idx});\n`;
  }

  out += `${indent}  const __dpPanelTitle = await __formatText(${JSON.stringify(d.title || '')});\n`;
  out += `${indent}  const __dpEmbed = new EmbedBuilder().setColor(${JSON.stringify(d.color || '#2b82d9')});\n`;
  out += `${indent}  if (__dpPanelTitle) __dpEmbed.setTitle(__dpPanelTitle);\n`;
  out += `${indent}  __dpEmbed.setDescription(await __formatText(${JSON.stringify(d.message || 'Select an option below!')}) || '\\u200B');\n`;
  out += `${indent}  const __dpPayload = { embeds: [__dpEmbed], components: [__dpRow] };\n`;
  out += `${indent}  const __dpChId = await __formatText(${JSON.stringify(d.channelId || '')});\n`;
  out += `${indent}  if (__dpChId) {\n`;
  out += `${indent}    const __dpCh = guild?.channels?.cache?.get(__dpChId) || client?.channels?.cache?.get(__dpChId) || await client?.channels?.fetch(__dpChId).catch(() => null);\n`;
  out += `${indent}    if (__dpCh && __dpCh.send) {\n`;
  out += `${indent}      let __dpExisting = null;\n`;
  out += `${indent}      if (__dpCh.messages?.fetch) {\n`;
  out += `${indent}        const __dpRecent = await __dpCh.messages.fetch({ limit: 50 }).catch(() => null);\n`;
  out += `${indent}        if (__dpRecent) {\n`;
        out += `${indent}          __dpExisting = __dpRecent.find((m) => m.author?.id === client.user?.id && Array.isArray(m.components) && m.components.some((r) => r.components?.some((c) => String(c.customId || '').startsWith('dbm_dp_menu'))));\n`;
  out += `${indent}        }\n`;
  out += `${indent}      }\n`;
  out += `${indent}      if (__dpExisting) await __dpExisting.edit(__dpPayload).catch(() => null);\n`;
  out += `${indent}      else await __dpCh.send(__dpPayload).catch(() => null);\n`;
  out += `${indent}    }\n`;
  out += `${indent}  }
else if (typeof btnInteraction !== 'undefined' && btnInteraction) {\n`;
  out += `${indent}    client.__customButtons = client.__customButtons || new Map();\n`;
  out += `${indent}    if (!client.__customButtons.has('dbm_dp_cancel')) client.__customButtons.set('dbm_dp_cancel', async (b) => { await b.update({ content: 'Cancelled.', embeds: [], components: [] }).catch(() => null); });\n`;
  out += `${indent}    const __dpCancelRow = new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('dbm_dp_cancel').setLabel('Cancel').setStyle(ButtonStyle.Secondary));\n`;
  out += `${indent}    const __dpEphemeral = { embeds: [__dpEmbed], components: [__dpRow, __dpCancelRow], flags: MessageFlags.Ephemeral };\n`;
  out += `${indent}    if (btnInteraction.deferred || btnInteraction.replied) await btnInteraction.followUp(__dpEphemeral).catch(() => null);\n`;
  out += `${indent}    else await btnInteraction.reply(__dpEphemeral).catch(() => null);\n`;
  out += `${indent}  }
else if (typeof interaction !== 'undefined' && interaction) {\n`;
  out += `${indent}    if (interaction.deferred || interaction.replied) await interaction.followUp(__dpPayload);\n`;
  out += `${indent}    else await (interaction.deferred && !interaction.replied ? interaction.editReply : interaction.reply).call(interaction, __dpPayload);\n`;
  out += `${indent}  }\n`;
  out += `${indent}}\n`;

  return { code: out, nextIndex: j - 1 };
}




function buildFormatTextCode(isEvent) {
  let c = '';
  c += "    const __dbRowCache = {};\n";
  c += "    const __formatText = async (text) => {\n";
  c += "      if (!text) return '';\n";
      c += "      const __aMem = executorMember || message?.member || null;\n";
      c += "      const __aUsr = __aMem?.user || interaction?.user || message?.author || arg1?.user || null;\n";
      c += "      const __tId = lastAffectedUserId || targetUserId || __aUsr?.id || '';\n";
      c += "      let __tMem = null;\n";
      c += "      if (__tId && guild) { __tMem = guild.members.cache.get(__tId) || await guild.members.fetch(__tId).catch(() => null); }\n";
      c += "      if (!__tMem) __tMem = __aMem || null;\n";
      c += "      let __tUsr = __tMem?.user || (__tId === __aUsr?.id ? __aUsr : null) || null;\n";
      c += "      if (!__tUsr && __tId) { try { __tUsr = await client.users.fetch(__tId).catch(() => null); } catch (_) {} }\n";
      c += "      const __rId = lastAffectedRoleId || targetRoleId || '';\n";
      c += "      const __role = (__rId && guild ? guild.roles.cache.get(__rId) : null) || arg1?.role || (arg1?.permissions && arg1?.color !== undefined ? arg1 : null);\n";
      c += "      const __ch = interaction?.channel || message?.channel || arg1?.channel || (arg1?.type !== undefined && arg1?.id ? arg1 : null);\n";
      c += "      let __allMembers = null;\n";
      c += "      if (guild && guild.members.cache.size === 0) { __allMembers = await guild.members.fetch().catch(() => null); }\n";
      c += "      const __g = guild || client?.guilds?.cache?.first() || null;\n";
      c += "      const __membersCache = __allMembers || (__g?.members?.cache) || null;\n";
  c += "      const __fmtDate = (d) => d ? d.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }) : 'Unknown';\n";
  c += "      const __fmtDateTime = (d) => d ? d.toLocaleString('en-US', { month: '2-digit', day: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' }).replace(',', ' @') : 'Unknown';\n";
  c += "      const __roleList = (m) => m ? (m.roles.cache.filter(r => r.id !== guild?.id).map(r => `<@&${r.id}>`).join(', ') || 'None') : 'None';\n";
  c += "      let res = String(text)\n";
  c += "        .replace(/\\{date\\}/g, __fmtDate(new Date()))\n";
  c += "        .replace(/\\{time\\}/g, new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }))\n";
  c += "        .replace(/\\{timestamp\\}/g, `<t:${Math.floor(Date.now() / 1000)}:R>`)\n";
  // Author
  c += "        .replace(/\\{author\\.id\\}/g, __aUsr?.id || '')\n";
  c += "        .replace(/\\{author\\.name\\}/g, __aUsr?.username || 'Unknown')\n";
  c += "        .replace(/\\{author\\.tag\\}/g, __aUsr?.globalName || __aUsr?.username || 'Unknown')\n";
  c += "        .replace(/\\{author\\.nickname\\}/g, __aMem?.displayName || __aUsr?.username || 'None')\n";
  c += "        .replace(/\\{author\\.avatar\\}/g, __aMem?.displayAvatarURL?.({ dynamic: true }) || __aUsr?.displayAvatarURL?.({ dynamic: true }) || '')\n";
  c += "        .replace(/\\{author\\.created\\}/g, __fmtDateTime(__aUsr?.createdAt))\n";
  c += "        .replace(/\\{author\\.joined\\}/g, __fmtDateTime(__aMem?.joinedAt))\n";
  c += "        .replace(/\\{author\\.roles\\}/g, __roleList(__aMem))\n";
  c += "        .replace(/\\{author\\.highest_role\\}/g, __aMem?.roles?.highest && __aMem.roles.highest.id !== guild?.id ? `<@&${__aMem.roles.highest.id}>` : 'None')\n";
  c += "        .replace(/\\{author\\}/g, __aUsr?.id ? `<@${__aUsr.id}>` : '')\n";
  // Target / User
  c += "        .replace(/\\{target\\.id\\}/g, __tId)\n";
  c += "        .replace(/\\{target\\.name\\}/g, __tUsr?.username || 'Unknown')\n";
  c += "        .replace(/\\{target\\.nickname\\}/g, __tMem?.displayName || __tUsr?.username || 'None')\n";
  c += "        .replace(/\\{target\\.avatar\\}/g, __tMem?.displayAvatarURL?.({ dynamic: true }) || __tUsr?.displayAvatarURL?.({ dynamic: true }) || '')\n";
  c += "        .replace(/\\{target\\.created\\}/g, __fmtDateTime(__tUsr?.createdAt))\n";
  c += "        .replace(/\\{target\\.joined\\}/g, __fmtDateTime(__tMem?.joinedAt))\n";
  c += "        .replace(/\\{target\\.roles\\}/g, __roleList(__tMem))\n";
  c += "        .replace(/\\{target\\.highest_role\\}/g, __tMem?.roles?.highest && __tMem.roles.highest.id !== guild?.id ? `<@&${__tMem.roles.highest.id}>` : 'None')\n";
  c += "        .replace(/\\{target\\.voice_channel\\}/g, __tMem?.voice?.channelId ? `<#${__tMem.voice.channelId}>` : 'None')\n";
  c += "        .replace(/\\{target\\}|\\{user\\}/g, __tId ? `<@${__tId}>` : '')\n";
  // Role
  c += "        .replace(/\\{role\\.id\\}/g, __role?.id || __rId || '')\n";
  c += "        .replace(/\\{role\\.name\\}/g, __role?.name || '')\n";
  c += "        .replace(/\\{role\\.color\\}/g, __role?.hexColor || '#000000')\n";
  c += "        .replace(/\\{role\\.position\\}/g, __role?.position !== undefined ? String(__role.position) : '')\n";
  c += "        .replace(/\\{role\\.members\\}/g, __role?.members ? String(__role.members.size) : '0')\n";
  c += "        .replace(/\\{role\\.mentionable\\}/g, __role?.mentionable ? 'Yes' : 'No')\n";
  c += "        .replace(/\\{role\\.hoisted\\}/g, __role?.hoist ? 'Yes' : 'No')\n";
  c += "        .replace(/\\{role\\}/g, (__role?.id || __rId) ? `<@&${__role?.id || __rId}>` : '')\n";
  // Channel & Message
  c += "        .replace(/\\{channel\\.id\\}/g, __ch?.id || '')\n";
  c += "        .replace(/\\{channel\\.name\\}/g, __ch?.name || '')\n";
  c += "        .replace(/\\{channel\\.topic\\}/g, __ch?.topic || 'None')\n";
  c += "        .replace(/\\{channel\\.category\\}/g, __ch?.parent?.name || 'None')\n";
  c += "        .replace(/\\{channel\\.slowmode\\}/g, String(__ch?.rateLimitPerUser ?? 0))\n";
  c += "        .replace(/\\{channel\\}/g, __ch?.id ? `<#${__ch.id}>` : '')\n";
  c += "        .replace(/\\{message\\.content\\}/g, message?.content || '')\n";
  c += "        .replace(/\\{message\\.id\\}/g, message?.id || '')\n";
  c += "        .replace(/\\{message\\.url\\}/g, message?.url || '')\n";
  c += "        .replace(/\\{message\\.author\\}/g, message?.author ? `<@${message.author.id}>` : '')\n";
  c += "        .replace(/\\{message\\.author\\.id\\}/g, message?.author?.id || '')\n";
  c += "        .replace(/\\{message\\.author\\.name\\}/g, message?.author?.username || '')\n";
  c += "        .replace(/\\{message\\.reaction_count\\}/g, message?.reactions?.cache ? String(message.reactions.cache.reduce((sum, r) => sum + r.count, 0)) : '0')\n";
  c += "        .replace(/\\{focused_option\\}/g, interaction?.focusedOption?.value || interaction?.focusedOption?.name || '')\n";
  c += "        .replace(/\\{interaction\\.values\\}/g, interaction?.values ? String(interaction.values.join(', ')) : '')\n";
  // Server
  c += "        .replace(/\\{server\\.id\\}/g, __g?.id || '')\n";
  c += "        .replace(/\\{server\\.owner_id\\}/g, __g?.ownerId || '')\n";
  c += "        .replace(/\\{server\\.owner\\}/g, __g?.ownerId ? `<@${__g.ownerId}>` : '')\n";
  c += "        .replace(/\\{server\\.members\\}/g, String(__g?.memberCount || ''))\n";
  c += "        .replace(/\\{server\\.humans\\}/g, __membersCache ? String(__membersCache.filter(m => !m.user.bot).size) : String(__g?.memberCount || '0'))\n";
  c += "        .replace(/\\{server\\.bots\\}/g, __membersCache ? String(__membersCache.filter(m => m.user.bot).size) : '0')\n";
  c += "        .replace(/\\{server\\.roles_count\\}/g, __g?.roles?.cache ? String(__g.roles.cache.size) : '')\n";
  c += "        .replace(/\\{server\\.channels_count\\}/g, __g?.channels?.cache ? String(__g.channels.cache.size) : '')\n";
  c += "        .replace(/\\{server\\.boosts\\}/g, String(__g?.premiumSubscriptionCount || '0'))\n";
  c += "        .replace(/\\{server\\.boost_tier\\}/g, String(__g?.premiumTier || '0'))\n";
  c += "        .replace(/\\{server\\.created\\}/g, __fmtDate(__g?.createdAt))\n";
  c += "        .replace(/\\{server\\.icon\\}/g, __g?.iconURL?.({ dynamic: true }) || '')\n";
  c += "        .replace(/\\{server\\}/g, __g?.name || '')\n";
  // Bot
  c += "        .replace(/\\{bot\\.id\\}/g, client?.user?.id || '')\n";
  c += "        .replace(/\\{bot\\.name\\}/g, client?.user?.username || '')\n";
  c += "        .replace(/\\{bot\\.avatar\\}/g, client?.user?.displayAvatarURL?.({ dynamic: true }) || '')\n";
  c += "        .replace(/\\{bot\\.ping\\}/g, String(Math.max(1, Math.round(client?.ws?.ping ?? 0))))\n";
  c += "        .replace(/\\{bot\\.health\\}/g, (() => { const p = Math.round(client?.ws?.ping ?? 0); return p < 120 ? '\\uD83D\\uDFE2 Running Good' : (p < 250 ? '\\uD83D\\uDFE1 Moderate Latency' : '\\uD83D\\uDD34 Running Slow'); })())\n";
  c += "        .replace(/\\{bot\\.uptime\\}/g, (() => { const s = Math.floor((client?.uptime || 0) / 1000); const h = Math.floor(s / 3600); const m = Math.floor((s % 3600) / 60); return `${h}h ${m}m ${s % 60}s`; })())\n";
  c += "        .replace(/\\{bot\\.servers\\}/g, String(client?.guilds?.cache?.size ?? 1))\n";
  c += "        .replace(/\\{bot\\}/g, client?.user?.id ? `<@${client.user.id}>` : '')\n";
  c += "        .replace(/\\{datetime\\}/g, __fmtDateTime(new Date()))\n";
  c += "        .replace(/\\{unix\\}/g, String(Math.floor(Date.now() / 1000)))\n";
  c += "        .replace(/\\{timestamp\\.full\\}/g, `<t:${Math.floor(Date.now() / 1000)}:F>`)\n";
  c += "        .replace(/\\{timestamp\\.short\\}/g, `<t:${Math.floor(Date.now() / 1000)}:t>`)\n";
  c += "        .replace(/\\{random\\.100\\}/g, String(Math.floor(Math.random() * 100) + 1))\n";
  c += "        .replace(/\\{random\\.1000\\}/g, String(Math.floor(Math.random() * 1000) + 1))\n";
  c += "        .replace(/\\{random\\.dice\\}/g, String(Math.floor(Math.random() * 6) + 1))\n";
  c += "        .replace(/\\{random\\.coin\\}/g, Math.random() < 0.5 ? 'Heads' : 'Tails')\n";
  c += "        .replace(/\\{author\\.created_unix\\}/g, __aUsr?.createdTimestamp ? `<t:${Math.floor(__aUsr.createdTimestamp / 1000)}:R>` : 'Unknown')\n";
  c += "        .replace(/\\{author\\.joined_unix\\}/g, __aMem?.joinedTimestamp ? `<t:${Math.floor(__aMem.joinedTimestamp / 1000)}:R>` : 'Unknown')\n";
  c += "        .replace(/\\{author\\.roles_count\\}/g, __aMem ? String(Math.max(0, __aMem.roles.cache.size - 1)) : '0')\n";
  c += "        .replace(/\\{author\\.color\\}/g, __aMem?.displayHexColor || '#000000')\n";
  c += "        .replace(/\\{author\\.voice_channel\\}/g, __aMem?.voice?.channelId ? `<#${__aMem.voice.channelId}>` : 'None')\n";
  c += "        .replace(/\\{author\\.is_bot\\}/g, __aUsr?.bot ? 'Yes' : 'No')\n";
  c += "        .replace(/\\{target\\.tag\\}/g, __tUsr?.globalName || __tUsr?.username || 'Unknown')\n";
  c += "        .replace(/\\{target\\.created_unix\\}/g, __tUsr?.createdTimestamp ? `<t:${Math.floor(__tUsr.createdTimestamp / 1000)}:R>` : 'Unknown')\n";
  c += "        .replace(/\\{target\\.joined_unix\\}/g, __tMem?.joinedTimestamp ? `<t:${Math.floor(__tMem.joinedTimestamp / 1000)}:R>` : 'Unknown')\n";
  c += "        .replace(/\\{target\\.roles_count\\}/g, __tMem ? String(Math.max(0, __tMem.roles.cache.size - 1)) : '0')\n";
  c += "        .replace(/\\{target\\.color\\}/g, __tMem?.displayHexColor || '#000000')\n";
  c += "        .replace(/\\{target\\.is_bot\\}/g, __tUsr?.bot ? 'Yes' : 'No')\n";
  c += "        .replace(/\\{role\\.managed\\}/g, __role?.managed ? 'Yes' : 'No')\n";
  c += "        .replace(/\\{channel\\.nsfw\\}/g, __ch?.nsfw ? 'Yes' : 'No')\n";
  c += "        .replace(/\\{channel\\.position\\}/g, __ch?.position !== undefined ? String(__ch.position) : '0')\n";
  c += "        .replace(/\\{message\\.attachments\\}/g, message?.attachments?.size ? message.attachments.map(a => a.url).join(' ') : 'None')\n";
  c += "        .replace(/\\{server\\.emojis_count\\}/g, __g?.emojis?.cache ? String(__g.emojis.cache.size) : '0')\n";
  c += "        .replace(/\\{server\\.stickers_count\\}/g, __g?.stickers?.cache ? String(__g.stickers.cache.size) : '0')\n";
  c += "        .replace(/\\{server\\.vanity\\}/g, __g?.vanityURLCode ? `discord.gg/${__g.vanityURLCode}` : 'None')\n";
  c += "        .replace(/\\{server\\.banner\\}/g, __g?.bannerURL?.({ size: 1024 }) || '')\n";
  c += "        .replace(/\\{bot\\.memory\\}/g, `${(process.memoryUsage().rss / 1024 / 1024).toFixed(1)} MB`)\n";
  c += "        .replace(/\\{bot\\.users\\}/g, String(client?.guilds?.cache?.reduce((acc, g) => acc + (g.memberCount || 0), 0) || __g?.memberCount || 0))\n";
  c += "        .replace(/\\{@&(\\d+)\\}/g, '<@&$1>')\n";
  c += "        .replace(/\\{@(\\d+)\\}/g, '<@$1>')\n";
  c += "        .replace(/\\{#(\\d+)\\}/g, '<#$1>');\n";
  c += "      res = res.replace(/\\{temp\\.([a-zA-Z0-9_-]+)\\}/g, (_, k) => resolvedOptions[k] !== undefined ? String(resolvedOptions[k]) : '');\n";
  c += "      res = res.replace(/\\{server_var\\.([a-zA-Z0-9_-]+)\\}/g, (_, k) => guild ? String(dbMiddleware.get('server_vars', `${guild.id}:${k}`, '')) : '');\n";
  c += "      res = res.replace(/\\{user_var\\.([a-zA-Z0-9_-]+)\\}/g, (_, k) => (guild && __tId) ? String(dbMiddleware.get('user_vars', `${guild.id}:${__tId}:${k}`, '')) : '');\n";
      c += "      res = res.replace(/\\{db\\.([a-zA-Z0-9_-]+)\\.([a-zA-Z0-9_.:-]+)\\}/g, (_, tbl, k) => String(dbMiddleware.get(tbl, k, '')));\n";
      c += "      res = res.replace(/\\{api\\.([a-zA-Z0-9_.-]+)\\}/g, (_, k) => resolvedOptions[`_api${k}`] !== undefined ? String(resolvedOptions[`_api${k}`]) : '');\n";
      c += "      res = res.replace(/\\{webhook\\.([a-zA-Z0-9_.-]+)\\}/g, (_, k) => resolvedOptions[`__webhook_${k}`] !== undefined ? String(resolvedOptions[`__webhook_${k}`]) : '');\n";
  c += "      const __dbMatches = [...res.matchAll(/\\{database\\.([a-zA-Z0-9_]+)\\.([a-zA-Z0-9_]+)\\}/g)];\n";
  c += "      if (__dbMatches.length > 0 && __tId) {\n";
  c += "        const __tables = [...new Set(__dbMatches.map(m => m[1]))];\n";
  c += "        for (const __tbl of __tables) {\n";
  c += "          const __cacheKey = `${__tbl}:${__tId}`;\n";
  c += "          if (!Object.prototype.hasOwnProperty.call(__dbRowCache, __cacheKey)) {\n";
  c += "            const __q = await dbMiddleware.query(`SELECT * FROM \\`${__tbl}\\` WHERE discord_id = ? LIMIT 1`, [__tId]).catch(() => null);\n";
  c += "            __dbRowCache[__cacheKey] = (Array.isArray(__q?.rows) && __q.rows[0]) ? __q.rows[0] : null;\n";
  c += "          }\n";
  c += "        }\n";
  c += "        res = res.replace(/\\{database\\.([a-zA-Z0-9_]+)\\.([a-zA-Z0-9_]+)\\}/g, (_, tbl, col) => {\n";
  c += "          const __row = __dbRowCache[`${tbl}:${__tId}`];\n";
  c += "          return (__row && __row[col] !== undefined && __row[col] !== null) ? String(__row[col]) : 'Not Found';\n";
  c += "        });\n";
  c += "      }\n";
  c += "      res = res.replace(/\\{linked_server\\.name\\}/g, resolvedOptions['__linked_name'] || '');\n";
  c += "      res = res.replace(/\\{linked_server\\.id\\}/g, resolvedOptions['__linked_id'] || '');\n";
  c += "      res = res.replace(/\\{linked_server\\.members\\}/g, resolvedOptions['__linked_members'] || '0');\n";
  c += "      res = res.replace(/\\{linked_server\\.boosts\\}/g, resolvedOptions['__linked_boosts'] || '0');\n";
  c += "      res = res.replace(/\\{linked_server\\.icon\\}/g, resolvedOptions['__linked_icon'] || '');\n";
  c += "      res = res.replace(/\\{linked_server\\.owner\\}/g, resolvedOptions['__linked_owner'] || '');\n";
  c += "      res = res.replace(/\\{linked_server\\.has_member\\}/g, resolvedOptions['__linked_has_member'] || 'No');\n";
  c += "      // Panel placeholders\n";
  c += "      if (resolvedOptions['panel.title'] !== undefined) res = res.replace(/\\{panel\\.title\\}/g, String(resolvedOptions['panel.title']));\n";
  c += "      if (resolvedOptions['panel.description'] !== undefined) res = res.replace(/\\{panel\\.description\\}/g, String(resolvedOptions['panel.description']));\n";
  c += "      if (resolvedOptions['panel.field_1'] !== undefined) res = res.replace(/\\{panel\\.field_1\\}/g, String(resolvedOptions['panel.field_1']));\n";
  c += "      if (resolvedOptions['panel.field_2'] !== undefined) res = res.replace(/\\{panel\\.field_2\\}/g, String(resolvedOptions['panel.field_2']));\n";
  c += "      if (resolvedOptions['panel.field_3'] !== undefined) res = res.replace(/\\{panel\\.field_3\\}/g, String(resolvedOptions['panel.field_3']));\n";
  c += "      if (resolvedOptions['panel.field_4'] !== undefined) res = res.replace(/\\{panel\\.field_4\\}/g, String(resolvedOptions['panel.field_4']));\n";
  c += "      if (resolvedOptions['panel.field_5'] !== undefined) res = res.replace(/\\{panel\\.field_5\\}/g, String(resolvedOptions['panel.field_5']));\n";
  c += "      if (resolvedOptions['panel.field_6'] !== undefined) res = res.replace(/\\{panel\\.field_6\\}/g, String(resolvedOptions['panel.field_6']));\n";
  c += "      if (resolvedOptions['panel.field_7'] !== undefined) res = res.replace(/\\{panel\\.field_7\\}/g, String(resolvedOptions['panel.field_7']));\n";
  c += "      if (resolvedOptions['panel.field_8'] !== undefined) res = res.replace(/\\{panel\\.field_8\\}/g, String(resolvedOptions['panel.field_8']));\n";
  c += "      if (resolvedOptions['panel.field_9'] !== undefined) res = res.replace(/\\{panel\\.field_9\\}/g, String(resolvedOptions['panel.field_9']));\n";
  c += "      if (resolvedOptions['panel.field_10'] !== undefined) res = res.replace(/\\{panel\\.field_10\\}/g, String(resolvedOptions['panel.field_10']));\n";
  c += "      // Created entity IDs must be resolved raw (never mention-wrapped)\n";
  c += "      res = res.replace(/\\{created_channel_id\\}/g, resolvedOptions['created_channel_id'] || '');\n";
  c += "      res = res.replace(/\\{created_role_id\\}/g, resolvedOptions['created_role_id'] || '');\n";
  c += "      res = res.replace(/\\{created_thread_id\\}/g, resolvedOptions['created_thread_id'] || '');\n";
  c += "      // Generic resolvedOptions fallback (snowflake-only mention wrapping)\n";
  c += "      res = res.replace(/\\{([a-zA-Z0-9_.-]+)\\}/g, (_, k) => {\n";
  c += "        if (k.startsWith('server_var') || k.startsWith('user_var') || k.startsWith('api') || k.startsWith('webhook') || k.startsWith('database') || k.startsWith('linked_server') || k.startsWith('panel') || k.startsWith('temp')) return '';\n";
  c += "        const val = resolvedOptions[k];\n";
  c += "        if (val === undefined || val === null || val === '') return '';\n";
  c += "        const s = String(val);\n";
  c += "        if (/^\\d{17,20}$/.test(s)) return `<@${s}>`;\n";
  c += "        return s;\n";
  c += "      });\n";
  c += "      // Second pass for nested placeholder resolution\n";
  c += "      res = res.replace(/\\{([a-zA-Z0-9_.-]+)\\}/g, (_, k) => {\n";
  c += "        const val = resolvedOptions[k];\n";
  c += "        if (val === undefined || val === null || val === '') return '';\n";
  c += "        return String(val);\n";
  c += "      });\n";
  c += "      return res;\n";
  c += "    };\n\n";
  return c;
}



function compileCommandToJS(cmd) {
  const actions = Array.isArray(cmd.actions) ? cmd.actions : [];
  let triggerName = (cmd.name || 'command').toLowerCase().replace(/[^a-z0-9_-]/g, '-');
  let prefix = '!';
  let description = cmd.description || 'Custom bot command';
  let type = 'slash';
  const dbMiddleware = require('../middleground/database.js');

  // Flatten top-level and nested actions into one ordered execution list
  const flatActions = [];
  const flatten = (arr) => {
    for (const a of arr) {
      flatActions.push(a);
      if (a.children) flatten(a.children);
    }
  };
  flatten(cmd.actions || []);

  function __formatText(tpl, resolvedOptions, executorMember, targetUserId, guild) {
    if (typeof tpl !== 'string') return tpl;
    return tpl
      .replace(/{author\.id}/g, executorMember?.id || '')
      .replace(/{target\.id}/g, targetUserId || '')
      .replace(/{server\.id}/g, guild?.id || '')
      .replace(/{author}/g, `<@${executorMember?.id}>`)
      .replace(/{user}/g, `<@${targetUserId || executorMember?.id}>`)
      .replace(/{role}/g, resolvedOptions['role'] ? `<@&${resolvedOptions['role']}>` : '')
      .replace(/{channel}/g, `<#${guild?.id}>`)
      .replace(/{server}/g, guild?.name || '')
      .replace(/{server\.members}/g, String(guild?.memberCount || ''))
      .replace(/{date}/g, new Date().toLocaleDateString())
      .replace(/{time}/g, new Date().toLocaleTimeString())
      .replace(/{datetime}/g, new Date().toLocaleString())
      .replace(/{server\.icon}/g, guild?.iconURL?.() || '')
      .replace(/{bot\.avatar}/g, '')
      .replace(/{author\.avatar}/g, executorMember?.displayAvatarURL?.() || '')
      .replace(/{target\.avatar}/g, '');
  }

  // Extract trigger settings and slash options (sort required options before optional options per Discord API rules)
  const requiredOptionBuilders = [];
  const optionalOptionBuilders = [];

  for (const a of flatActions) {
    const d = a.data || {};
    if (a.type === 'slash_command') {
      type = 'slash';
      if (d.triggerName) triggerName = d.triggerName.toLowerCase().replace(/[^a-z0-9_-]/g, '-');
      if (d.description) description = d.description;
    } else if (a.type === 'prefix_command') {
      type = 'prefix';
      if (d.prefix) prefix = d.prefix;
      if (d.triggerName) triggerName = d.triggerName.trim();
    } else if (a.type === 'user_argument') {
      const rawOptName = d.optionName || 'user';
      const optName = rawOptName.toLowerCase().replace(/[^a-z0-9_-]/g, '_');
      const optDesc = d.description || 'Select a user';
      const req = Boolean(d.required);
      const b = `.addUserOption(opt => opt.setName(${JSON.stringify(optName)}).setDescription(${JSON.stringify(optDesc)}).setRequired(${req}))`;
      (req ? requiredOptionBuilders : optionalOptionBuilders).push(b);
    } else if (a.type === 'role_argument') {
      const rawOptName = d.optionName || 'role';
      const optName = rawOptName.toLowerCase().replace(/[^a-z0-9_-]/g, '_');
      const optDesc = d.description || 'Select a role';
      const req = Boolean(d.required);
      const b = `.addRoleOption(opt => opt.setName(${JSON.stringify(optName)}).setDescription(${JSON.stringify(optDesc)}).setRequired(${req}))`;
      (req ? requiredOptionBuilders : optionalOptionBuilders).push(b);
    } else if (a.type === 'number_argument') {
      const rawOptName = d.optionName || 'number';
      const optName = rawOptName.toLowerCase().replace(/[^a-z0-9_-]/g, '_');
      const optDesc = d.description || 'Enter a number';
      const req = Boolean(d.required);
      const b = `.addNumberOption(opt => opt.setName(${JSON.stringify(optName)}).setDescription(${JSON.stringify(optDesc)}).setRequired(${req}))`;
      (req ? requiredOptionBuilders : optionalOptionBuilders).push(b);
    } else if (a.type === 'time_argument') {
      const optName = (d.optionName || 'duration').toLowerCase().replace(/[^a-z0-9_-]/g, '_');
      const optDesc = d.description || 'Duration (e.g. 30s, 10m, 2h, 1d)';
      const req = Boolean(d.required);
      const b = `.addStringOption(opt => opt.setName(${JSON.stringify(optName)}).setDescription(${JSON.stringify(optDesc)}).setRequired(${req}))`;
      (req ? requiredOptionBuilders : optionalOptionBuilders).push(b);
    } else if (a.type === 'channel_argument') {
      const rawOptName = d.optionName || 'channel';
      const optName = rawOptName.toLowerCase().replace(/[^a-z0-9_-]/g, '_');
      const optDesc = d.description || 'Select a channel';
      const req = Boolean(d.required);
      const b = `.addChannelOption(opt => opt.setName(${JSON.stringify(optName)}).setDescription(${JSON.stringify(optDesc)}).setRequired(${req}))`;
      (req ? requiredOptionBuilders : optionalOptionBuilders).push(b);
    } else if (a.type === 'text_argument' || a.type === 'choice_argument') {
      const rawOptName = d.optionName || 'text';
      const optName = rawOptName.toLowerCase().replace(/[^a-z0-9_-]/g, '_');
      const optDesc = d.description || 'Enter text';
      const req = Boolean(d.required);
      let builder = `.addStringOption(opt => opt.setName(${JSON.stringify(optName)}).setDescription(${JSON.stringify(optDesc)}).setRequired(${req})`;
      if (d.choices) {
        const choicePairs = String(d.choices).split(',').map(s => s.trim()).filter(Boolean);
        for (const pair of choicePairs) {
          const [label, value] = pair.includes(':') ? pair.split(':') : [pair, pair];
          builder += `.addChoices({ name: ${JSON.stringify(label.trim())}, value: ${JSON.stringify(value.trim())} })`;
        }
      }
      builder += ')';
      (req ? requiredOptionBuilders : optionalOptionBuilders).push(builder);
    }
  }

  const slashOptionBuilders = [...requiredOptionBuilders, ...optionalOptionBuilders];

  let code = '';
    code += "const { EmbedBuilder, SlashCommandBuilder, MessageFlags, ActionRowBuilder, ButtonBuilder, ButtonStyle, StringSelectMenuBuilder, PermissionFlagsBits, ChannelType, WebhookClient, ActivityType } = require('discord.js');\n";
  code += "const rolesMiddleware = require('../resources/middleground/roles.js');\n";
  code += "const dbMiddleware = require('../resources/middleground/database.js');\n\n";
  code += STUDIO_REPORT_FN;
  code += "module.exports = {\n";
  code += `  data: new SlashCommandBuilder().setName(${JSON.stringify(triggerName)}).setDescription(${JSON.stringify(description || 'No description')})${slashOptionBuilders.join('')},\n`;
  code += `  name: ${JSON.stringify(triggerName)},\n`;
  code += `  prefix: ${JSON.stringify(prefix)},\n`;
  code += `  type: ${JSON.stringify(type)},\n`;
  code += `  description: ${JSON.stringify(description)},\n`;
  code += "  async execute({ interaction, message, client }) {\n";
  code += "    const guild = interaction?.guild || message?.guild;\n";
  code += "    const executorMember = interaction?.member || message?.member;\n";
  code += "    const rawArgs = interaction?.options ? [] : (message?.content?.trim().split(/\\s+/).slice(1) || []);\n";
  code += "    const resolvedOptions = {};\n";
  code += "    let targetUserId = null;\n";
  code += "    let targetRoleId = null;\n";
  code += "    let lastAffectedRoleId = null;\n";
  code += "    let lastAffectedUserId = null;\n";
  code += "    const arg1 = null;\n";
  code += buildFormatTextCode(false);

  let prefixArgIndex = 0;

  for (let i = 0; i < flatActions.length; i++) {
    const a = flatActions[i];
    const d = a.data || {};
    const indent = '    ';

    code += `${indent}try {\n`;
    switch (a.type) {
      case 'send_poll': {
        const question = JSON.stringify(d.question || 'Poll Question');
        const answersRaw = JSON.stringify(String(d.answers || '').split(',').map(s => s.trim()).filter(Boolean).slice(0, 5));
        const duration = Number(d.duration || 24);
        const multi = Boolean(d.allowMultiselect);
        code += `${indent}const __pollOpts = { question: { text: await __formatText(${question}) }, allowMultiselect: ${multi}, duration: ${duration}, answers: ${answersRaw}.map(t => ({ text: await __formatText(t) })) };\n`;
        code += `${indent}if (interaction) await (interaction.deferred && !interaction.replied ? interaction.editReply : interaction.reply).call(interaction, { poll: __pollOpts });\n`;
        code += `${indent}else if (message) await message.reply({ poll: __pollOpts });\n`;
        break;
      }

      case 'random_number_gen': {
        const min = Number(d.min || 0);
        const max = Number(d.max || 100);
        code += `${indent}resolvedOptions[${JSON.stringify(d.varName || 'rand')}] = String(Math.floor(Math.random() * (${max} - ${min} + 1)) + ${min});\n`;
        break;
      }

      case 'time_argument': {
        const optName = (d.optionName || 'duration').toLowerCase().replace(/[^a-z0-9_-]/g, '_');
        code += `${indent}{\n`;
        code += `${indent}  const __rawDur = String(interaction?.options?.getString(${JSON.stringify(optName)}) || rawArgs[${prefixArgIndex}] || '10m').trim();\n`;
        code += `${indent}  const __m = __rawDur.match(/^(\\d+(?:\\.\\d+)?)\\s*(s|sec|secs|second|seconds|m|min|mins|minute|minutes|h|hr|hrs|hour|hours|d|day|days|w|wk|week|weeks)?$/i);\n`;
        code += `${indent}  const __num = __m ? parseFloat(__m[1]) : 10;\n`;
        code += `${indent}  const __unit = (__m?.[2] || 'm').toLowerCase();\n`;
        code += `${indent}  const __mult = __unit.startsWith('s') ? 1 : __unit.startsWith('h') ? 3600 : __unit.startsWith('d') ? 86400 : __unit.startsWith('w') ? 604800 : 60;\n`;
        code += `${indent}  const __secs = Math.max(1, Math.round(__num * __mult));\n`;
        code += `${indent}  resolvedOptions[${JSON.stringify(optName)}] = __rawDur;\n`;
        code += `${indent}  resolvedOptions['duration_text'] = __rawDur;\n`;
        code += `${indent}  resolvedOptions['duration_seconds'] = String(__secs);\n`;
        code += `${indent}  resolvedOptions['duration_minutes'] = String(Math.max(1, Math.round(__secs / 60)));\n`;
        code += `${indent}  resolvedOptions['duration_ms'] = String(__secs * 1000);\n`;
        code += `${indent}}\n`;
        prefixArgIndex++;
        break;
      }

      case 'attachment_argument': {
        const optName = (d.attachmentName || 'attachment').toLowerCase().replace(/[^a-z0-9_-]/g, '_');
        code += `${indent}resolvedOptions['attachment'] = interaction?.options?.getAttachment(${JSON.stringify(optName)})?.url || message?.attachments?.first()?.url || '';\n`;
        break;
      }

      case 'role_permission': {
        const ids = String(d.roleIds || '').split(',').map((s) => s.trim()).filter(Boolean);
        const errMsg = d.errorMsg || 'You do not have permission to use this command.';
        code += `${indent}const __allowedRoles = ${JSON.stringify(ids)};\n`;
        code += `${indent}if (__allowedRoles.length > 0) { lastAffectedRoleId = __allowedRoles[0]; if (!targetRoleId) targetRoleId = __allowedRoles[0]; }\n`;
        code += `${indent}const __hasPerm = typeof rolesMiddleware === 'function' ? rolesMiddleware(executorMember, __allowedRoles) : (rolesMiddleware.hasAnyRole ? rolesMiddleware.hasAnyRole(executorMember, __allowedRoles) : __allowedRoles.some(id => executorMember?.roles?.cache?.has(id)));\n`;
        code += `${indent}if (!__hasPerm) {\n`;
        code += `${indent}  const __rolesMentions = __allowedRoles.map(id => \`<@&\${id}>\`).join(' or ');\n`;
        code += `${indent}  const __err = await __formatText(${JSON.stringify(errMsg)}.replace(/\\{roles\\}/g, __rolesMentions));\n`;
        code += `${indent}  if (interaction) await (interaction.deferred && !interaction.replied ? interaction.editReply : interaction.reply).call(interaction, { content: __err, allowedMentions: { parse: [] }, flags: MessageFlags.Ephemeral });\n`;
        code += `${indent}  else if (message) await message.reply({ content: __err, allowedMentions: { parse: [] } });\n`;
        code += `${indent}  return;\n`;
        code += `${indent}}\n`;
        break;
      }

      case 'user_argument': {
        const optName = (d.optionName || 'user').toLowerCase().replace(/[^a-z0-9_-]/g, '_');
        code += `${indent}const __userArg_${optName} = interaction?.options?.getUser(${JSON.stringify(optName)})?.id || (rawArgs[${prefixArgIndex}] || '').replace(/[<@!>]/g, '');\n`;
        code += `${indent}resolvedOptions[${JSON.stringify(optName)}] = __userArg_${optName};\n`;
        code += `${indent}if (__userArg_${optName}) { targetUserId = __userArg_${optName}; lastAffectedUserId = __userArg_${optName}; }\n`;
        prefixArgIndex++;
        break;
      }

      case 'role_argument': {
        const optName = (d.optionName || 'role').toLowerCase().replace(/[^a-z0-9_-]/g, '_');
        code += `${indent}const __roleArg_${optName} = interaction?.options?.getRole(${JSON.stringify(optName)})?.id || (rawArgs[${prefixArgIndex}] || '').replace(/[<@&>]/g, '');\n`;
        code += `${indent}resolvedOptions[${JSON.stringify(optName)}] = __roleArg_${optName};\n`;
        code += `${indent}if (__roleArg_${optName}) { targetRoleId = __roleArg_${optName}; lastAffectedRoleId = __roleArg_${optName}; }\n`;
        prefixArgIndex++;
        break;
      }

      case 'channel_argument': {
        const optName = (d.optionName || 'channel').toLowerCase().replace(/[^a-z0-9_-]/g, '_');
        code += `${indent}resolvedOptions[${JSON.stringify(optName)}] = interaction?.options?.getChannel(${JSON.stringify(optName)})?.id || (rawArgs[${prefixArgIndex}] || '').replace(/[<#>]/g, '');\n`;
        prefixArgIndex++;
        break;
      }

      case 'number_argument': {
        const optName = (d.optionName || 'number').toLowerCase().replace(/[^a-z0-9_-]/g, '_');
        code += `${indent}resolvedOptions[${JSON.stringify(optName)}] = String(interaction?.options?.getNumber(${JSON.stringify(optName)}) ?? rawArgs[${prefixArgIndex}] ?? '');\n`;
        prefixArgIndex++;
        break;
      }

      case 'text_argument':
      case 'choice_argument': {
        const optName = (d.optionName || 'text').toLowerCase().replace(/[^a-z0-9_-]/g, '_');
        code += `${indent}resolvedOptions[${JSON.stringify(optName)}] = interaction?.options?.getString(${JSON.stringify(optName)}) || rawArgs.slice(${prefixArgIndex}).join(' ');\n`;
        prefixArgIndex++;
        break;
      }

      case 'add_role':
      case 'remove_role': {
        const rawRole = String(d.roleId || '').trim().replace(/^\{|\}$/g, '');
        const op = a.type === 'add_role' ? 'add' : 'remove';
        code += `${indent}{\n`;
        code += `${indent}  const __roleId = (resolvedOptions[${JSON.stringify(rawRole)}] || ${JSON.stringify(rawRole)}) || targetRoleId;\n`;
        code += `${indent}  lastAffectedRoleId = __roleId;\n`;
        code += `${indent}  const __roleObj = guild ? await guild.roles.fetch(__roleId).catch(() => null) : null;\n`;
        code += `${indent}  if (__roleObj && guild?.members?.me && __roleObj.position >= guild.members.me.roles.highest.position) {\n`;
        code += `${indent}    if (interaction) await (interaction.deferred && !interaction.replied ? interaction.editReply : interaction.reply).call(interaction, { content: 'My bot role must be positioned above that role in Server Settings → Roles.', flags: MessageFlags.Ephemeral });\n`;
        code += `${indent}    return;\n`;
        code += `${indent}  }\n`;
        code += `${indent}  const __maxPermPos = Math.max(...__allowedRoles.map(id => executorMember?.roles?.cache?.get(id)?.position ?? -1));\n`;
        code += `${indent}  if (__roleObj && __maxPermPos >= 0 && __roleObj.position >= __maxPermPos) {\n`;
        code += `${indent}    if (interaction) await (interaction.deferred && !interaction.replied ? interaction.editReply : interaction.reply).call(interaction, { content: 'You cannot manage a role equal to or higher than your required permission role.', flags: MessageFlags.Ephemeral });\n`;
        code += `${indent}    return;\n`;
        code += `${indent}  }\n`;
        code += `${indent}  const __targetMember = targetUserId && guild ? await guild.members.fetch(targetUserId).catch(() => null) : executorMember;\n`;
        code += `${indent}  if (__targetMember && __roleId) await __targetMember.roles.${op}(__roleId);\n`;
        code += `${indent}}\n`;
        break;
      }

      case 'send_message': {
        const msgTemplate = d.message || '';
        const ephemeral = Boolean(d.ephemeral);
        code += `${indent}{\n`;
        code += `${indent}  let __msg = await __formatText(${JSON.stringify(msgTemplate)});\n`;
        code += `${indent}  if (interaction) {\n`;
        code += `${indent}    const __opts = { content: __msg };\n`;
        code += `${indent}    if (${ephemeral}) __opts.flags = MessageFlags.Ephemeral;\n`;
        code += `${indent}    if (interaction.deferred || interaction.replied) await interaction.followUp(__opts);\n`;
        code += `${indent}    else await (interaction.deferred && !interaction.replied ? interaction.editReply : interaction.reply).call(interaction, __opts);\n`;
        code += `${indent}  } else if (message) {\n`;
        code += `${indent}    await message.reply(__msg);\n`;
        code += `${indent}  }\n`;
        code += `${indent}}\n`;
        break;
      }

      case 'create_embed': {
        const res = compileEmbedContainer(flatActions, i, indent, false);
        code += res.code;
        i = res.nextIndex;
        break;
      }

      case 'global_ban':
      case 'global_kick': {
        const guildIds = String(d.guildIds || '');
        const reason = d.reason || 'No reason provided';
        const deleteDays = parseInt(d.deleteDays || 0);
        const op = a.type === 'global_ban' ? 'ban' : 'kick';
        code += `${indent}{\n`;
        code += `${indent}  const __userId = targetUserId || resolvedOptions['user'];\n`;
        code += `${indent}  let __affected = 0;\n`;
        code += `${indent}  const __targets = (${JSON.stringify(guildIds)} === 'all') ? client.guilds.cache.map(g => g.id) : ${JSON.stringify(guildIds)}.split(',').map(s => s.trim()).filter(Boolean);\n`;
        code += `${indent}  for (const gid of __targets) {\n`;
        code += `${indent}    const __g = client.guilds.cache.get(gid);\n`;
        code += `${indent}    if (__g) {\n`;
        code += `${indent}      const __m = await __g.members.fetch(__userId).catch(() => null);\n`;
        code += `${indent}      if (__m) { await __m[${JSON.stringify(op)}]( { reason: ${JSON.stringify(reason)} ${a.type === 'global_ban' ? ', deleteMessageDays: ' + deleteDays : ''} } ).catch(() => null); __affected++; }\n`;
        code += `${indent}    }\n`;
        code += `${indent}  }\n`;
        code += `${indent}  resolvedOptions['affected_servers'] = __affected;\n`;
        code += `${indent}}\n`;
        break;
      }
      case 'global_unban': {
        const userId = String(d.userId || '').trim();
        const guildIds = String(d.guildIds || '');
        const reason = d.reason || 'Global unban';
        code += `${indent}{\n`;
        code += `${indent}  const __rawUid = await __formatText(${JSON.stringify(userId)}) || targetUserId || resolvedOptions['user_id'] || resolvedOptions['userid'] || resolvedOptions['id'] || resolvedOptions['user'] || '';\n`;
        code += `${indent}  const __userId = String(__rawUid).replace(/[<@!>]/g, '').trim();\n`;
        code += `${indent}  if (__userId) { targetUserId = __userId; lastAffectedUserId = __userId; }\n`;
        code += `${indent}  const __reason = await __formatText(${JSON.stringify(reason)});\n`;
        code += `${indent}  let __affected = 0;\n`;
        code += `${indent}  const __targets = (${JSON.stringify(guildIds)}.trim().toLowerCase() === 'all') ? client.guilds.cache.map(g => g.id) : ${JSON.stringify(guildIds)}.split(',').map(s => s.trim()).filter(Boolean);\n`;
        code += `${indent}  for (const gid of __targets) {\n`;
        code += `${indent}    const __g = client.guilds.cache.get(gid) || await client.guilds.fetch(gid).catch(() => null);\n`;
        code += `${indent}    if (__g && __userId) {\n`;
        code += `${indent}      const __ok = await __g.bans.remove(__userId, __reason).then(() => true).catch(() => false);\n`;
        code += `${indent}      if (__ok) __affected++;\n`;
        code += `${indent}    }\n`;
        code += `${indent}  }\n`;
        code += `${indent}  resolvedOptions['affected_servers'] = String(__affected);\n`;
        code += `${indent}}\n`;
        break;
      }

      case 'unban_member': {
        const userId = d.userId || '';
        const reason = d.reason || 'No reason';
        code += `${indent}{\n`;
        code += `${indent}  const __uid = ${JSON.stringify(userId)} || targetUserId || resolvedOptions['user'];\n`;
        code += `${indent}  if (guild && __uid) await guild.bans.remove(__uid, ${JSON.stringify(reason)}).catch(() => null);\n`;
        code += `${indent}}\n`;
        break;
      }
      case 'timeout_member': {
        const minutes = parseInt(d.minutes || 0);
        const reason = d.reason || 'No reason';
        code += `${indent}{\n`;
        code += `${indent}  const __m = targetUserId && guild ? await guild.members.fetch(targetUserId).catch(() => null) : null;\n`;
        code += `${indent}  if (__m) await __m.timeout(minutes * 60 * 1000, ${JSON.stringify(reason)}).catch(() => null);\n`;
        code += `${indent}}\n`;
        break;
      }
      case 'purge_messages': {
        const amount = parseInt(d.amount || 1);
        code += `${indent}{\n`;
        code += `${indent}  if (channel) await channel.bulkDelete(${amount}, true).catch(() => null);\n`;
        code += `${indent}}\n`;
        break;
      }
      case 'set_nickname': {
        code += `${indent}{\n`;
        code += `${indent}  const __nick = await __formatText(${JSON.stringify(d.nickname || '')});\n`;
        code += `${indent}  const __m = targetUserId && guild ? await guild.members.fetch(targetUserId).catch(() => null) : executorMember;\n`;
        code += `${indent}  if (__m) await __m.setNickname(__nick || null).catch(() => null);\n`;
        code += `${indent}}\n`;
        break;
      }
      case 'db_set': {
        const mode = String(d.mode || 'set');
        if (mode === 'inc' || mode === 'dec') {
          code += `${indent}{\n`;
          code += `${indent}  const __cur = Number(dbMiddleware.get(${JSON.stringify(d.table)}, await __formatText(${JSON.stringify(d.key)}), '0')) || 0;\n`;
          code += `${indent}  const __delta = Number(await __formatText(${JSON.stringify(d.value)})) || 0;\n`;
          code += `${indent}  dbMiddleware.set(${JSON.stringify(d.table)}, await __formatText(${JSON.stringify(d.key)}), String(${mode === 'inc' ? '__cur + __delta' : '__cur - __delta'}), 'set');\n`;
          code += `${indent}}\n`;
        } else {
          code += `${indent}dbMiddleware.set(${JSON.stringify(d.table)}, await __formatText(${JSON.stringify(d.key)}), await __formatText(${JSON.stringify(d.value)}), ${JSON.stringify(d.mode)});\n`;
        }
        break;
      }
      case 'db_get': {
        code += `${indent}resolvedOptions[${JSON.stringify(d.varName)}] = dbMiddleware.get(${JSON.stringify(d.table)}, await __formatText(${JSON.stringify(d.key)}), ${JSON.stringify(d.defaultValue)});\n`;
        break;
      }
      case 'db_delete': {
        code += `${indent}dbMiddleware.delete(${JSON.stringify(d.table)}, await __formatText(${JSON.stringify(d.key)}));\n`;
        break;
      }
      case 'db_sql_query': {
        const vName = String(d.varName || 'sql_row').trim();
        code += `${indent}{\n`;
        code += `${indent}  const __params = ${JSON.stringify(d.params || '')} ? ${JSON.stringify(d.params || '')}.split(',').map(s => await __formatText(s.trim())) : [];\n`;
        code += `${indent}  const __res = await dbMiddleware.query(await __formatText(${JSON.stringify(d.query)}), __params);\n`;
        code += `${indent}  const __first = Array.isArray(__res?.rows) ? (__res.rows[0] || null) : null;\n`;
        code += `${indent}  resolvedOptions[${JSON.stringify(vName)}] = __first ? JSON.stringify(__first) : '';\n`;
        code += `${indent}  if (__first && typeof __first === 'object') {\n`;
        code += `${indent}    for (const [__col, __val] of Object.entries(__first)) {\n`;
        code += `${indent}      resolvedOptions[\`${vName}.\${__col}\`] = __val !== null && __val !== undefined ? String(__val) : 'None';\n`;
        code += `${indent}    }\n`;
        code += `${indent}  }\n`;
        code += `${indent}}\n`;
        break;
      }
      case 'send_dm': {
        const res = compileDmContainer(flatActions, i, indent);
        code += res.code;
        i = res.nextIndex;
        break;
      }
      case 'send_channel_message': {
        code += `${indent}{\n`;
        code += `${indent}  const __c = guild?.channels?.cache?.get(await __formatText(${JSON.stringify(d.channelId || '')})) || client.channels.cache.get(await __formatText(${JSON.stringify(d.channelId || '')}));\n`;
        code += `${indent}  if (__c && __c.send) await __c.send(await __formatText(${JSON.stringify(d.message || '')})).catch(() => null);\n`;
        code += `${indent}}\n`;
        break;
      }
      case 'discord_permission': {
        code += `${indent}if (!executorMember.permissions.has(${JSON.stringify(d.permission)})) {\n`;
        code += `${indent}  const __errMsg = await __formatText(${JSON.stringify(d.errorMsg || '')});\n`;
        code += `${indent}  if (interaction) await (interaction.deferred && !interaction.replied ? interaction.editReply : interaction.reply).call(interaction, { content: __errMsg, flags: MessageFlags.Ephemeral });\n`;
        code += `${indent}  return;\n`;
        code += `${indent}}\n`;
        break;
      }
      case 'kick_member':
      case 'ban_member': {
        const reason = d.reason || 'No reason provided';
        const method = a.type === 'kick_member' ? 'kick' : 'ban';
        code += `${indent}{\n`;
        code += `${indent}  const __targetMember = targetUserId && guild ? await guild.members.fetch(targetUserId).catch(() => null) : null;\n`;
        code += `${indent}  if (__targetMember) await __targetMember.${method}(${a.type === 'ban_member' ? `{ reason: ${JSON.stringify(reason)} }` : JSON.stringify(reason)});\n`;
        code += `${indent}}\n`;
        break;
      }
      case 'send_role_buttons': {
        const res = compileButtonPanelContainer(flatActions, i, indent, false);
        code += res.code;
        i = res.nextIndex;
        break;
      }
      case 'send_dropdown_menu': {
        const res = compileDropdownPanelContainer(flatActions, i, indent, false);
        code += res.code;
        i = res.nextIndex;
        break;
      }

      case 'send_role_dropdown': {
        code += `${indent}{\n`;
        code += `${indent}  const __rawOpts = String(${JSON.stringify(d.options || '')}).split(',').map(s => s.trim()).filter(Boolean);\n`;
        code += `${indent}  const __menuOpts = __rawOpts.map((entry, idx) => {\n`;
        code += `${indent}    const [lbl, rId, desc] = entry.split(':').map(x => x.trim());\n`;
        code += `${indent}    if (!lbl || !rId) return null;\n`;
        code += `${indent}    const o = { label: (await __formatText(lbl)).slice(0, 100), value: \`\${rId}:\${idx}\` };\n`;
        code += `${indent}    if (desc) o.description = (await __formatText(desc)).slice(0, 100);\n`;
        code += `${indent}    return o;\n`;
        code += `${indent}  }).filter(Boolean).slice(0, 25);\n`;
        code += `${indent}  const __menu = new StringSelectMenuBuilder().setCustomId('dbm_role_select').setPlaceholder(await __formatText(${JSON.stringify(d.placeholder || 'Select a role...')})).setMinValues(1).setMaxValues(Math.max(1, __menuOpts.length)).addOptions(__menuOpts);\n`;
        code += `${indent}  const __row = new ActionRowBuilder().addComponents(__menu);\n`;
        code += `${indent}  const __embed = new EmbedBuilder().setColor(${JSON.stringify(d.color || '#2b82d9')});\n`;
        if (d.title) code += `${indent}  __embed.setTitle(await __formatText(${JSON.stringify(d.title)}));\n`;
        code += `${indent}  __embed.setDescription(await __formatText(${JSON.stringify(d.message || 'Use the dropdown below to toggle your roles.')}));\n`;
        code += `${indent}  const __payload = { embeds: [__embed], components: [__row] };\n`;
        code += `${indent}  const __chId = await __formatText(${JSON.stringify(d.channelId || '')});\n`;
        code += `${indent}  if (__chId) {\n`;
        code += `${indent}    const __ch = guild?.channels?.cache?.get(__chId) || client.channels.cache.get(__chId);\n`;
        code += `${indent}    if (__ch && __ch.send) await __ch.send(__payload);\n`;
        code += `${indent}    if (interaction && !interaction.replied && !interaction.deferred) await (interaction.deferred && !interaction.replied ? interaction.editReply : interaction.reply).call(interaction, { content: 'Role dropdown menu sent!', flags: MessageFlags.Ephemeral });\n`;
        code += `${indent}  } else if (interaction) {\n`;
        code += `${indent}    if (interaction.deferred || interaction.replied) await interaction.followUp(__payload);\n`;
        code += `${indent}    else await (interaction.deferred && !interaction.replied ? interaction.editReply : interaction.reply).call(interaction, __payload);\n`;
        code += `${indent}  } else if (message) await message.channel.send(__payload);\n`;
        code += `${indent}}\n`;
        break;
      }

      case 'lock_channel': {
        const mins = Number(d.minutes) || 0;
        code += `${indent}{\n`;
        code += `${indent}  const __chId = await __formatText(${JSON.stringify(d.channelId || '')}) || interaction?.channelId || message?.channelId;\n`;
        code += `${indent}  const __ch = guild?.channels?.cache?.get(__chId) || (guild && __chId ? await guild.channels.fetch(__chId).catch(() => null) : null);\n`;
        code += `${indent}  const __reason = await __formatText(${JSON.stringify(d.reason || 'Channel locked by staff')});\n`;
        code += `${indent}  if (__ch && __ch.permissionOverwrites && guild?.roles?.everyone) {\n`;
        code += `${indent}    await __ch.permissionOverwrites.edit(guild.roles.everyone, { SendMessages: false, SendMessagesInThreads: false, AddReactions: false, Connect: false, Speak: false }, { reason: __reason }).catch(() => null);\n`;
        if (mins > 0) {
          code += `${indent}    setTimeout(async () => {\n`;
          code += `${indent}      await __ch.permissionOverwrites.edit(guild.roles.everyone, { SendMessages: null, SendMessagesInThreads: null, AddReactions: null, Connect: null, Speak: null }, { reason: 'Lockdown timer expired' }).catch(() => null);\n`;
          code += `${indent}      if (__ch.send) await __ch.send('🔓 **Lockdown has ended.**').catch(() => null);\n`;
          code += `${indent}    }, ${mins * 60000});\n`;
        }
        code += `${indent}  }\n`;
        code += `${indent}}\n`;
        break;
      }

      case 'unlock_channel': {
        code += `${indent}{\n`;
        code += `${indent}  const __chId = await __formatText(${JSON.stringify(d.channelId || '')}) || interaction?.channelId || message?.channelId;\n`;
        code += `${indent}  const __ch = guild?.channels?.cache?.get(__chId) || (guild && __chId ? await guild.channels.fetch(__chId).catch(() => null) : null);\n`;
        code += `${indent}  const __reason = await __formatText(${JSON.stringify(d.reason || 'Channel unlocked by staff')});\n`;
        code += `${indent}  if (__ch && __ch.permissionOverwrites && guild?.roles?.everyone) {\n`;
        code += `${indent}    await __ch.permissionOverwrites.edit(guild.roles.everyone, { SendMessages: null, SendMessagesInThreads: null, AddReactions: null, Connect: null, Speak: null }, { reason: __reason }).catch(() => null);\n`;
        code += `${indent}  }\n`;
        code += `${indent}}\n`;
        break;
      }

      case 'wait': {
        const ms = (Number(d.seconds) || 1) * 1000;
        code += `${indent}await new Promise((r) => setTimeout(r, ${ms}));\n`;
        break;
      }

      default:
        code += compileExtraAction(a, indent, false);
        break;
    }
    code += `${indent}} catch (__studioErr) { __studioReport(__studioErr, ${i}, ${JSON.stringify(a.label || a.type)}, 'Command'); }\n`;
  }

  code += "  }\n";
  code += "};\n";
  return code;
}

function compileEventToJS(evt) {
  const flatActions = [];
  const flatten = (arr) => {
    for (const a of arr || []) {
      flatActions.push(a);
      if (a.children) flatten(a.children);
    }
  };
  flatten(evt.actions || []);

  const eventTriggers = new Set([
    'guildMemberAdd', 'guildMemberRemove', 'guildMemberUpdate',
    'guildBanAdd', 'guildBanRemove', 'messageCreate', 'messageUpdate',
    'messageDelete', 'channelCreate', 'channelDelete', 'roleCreate',
    'roleDelete', 'voiceStateUpdate', 'guildBoost', 'guildBoostRemove', 'ready',
    'buttonClick', 'dropdownSelect', 'messageReactionAdd', 'messageReactionRemove',
    'memberNicknameChanged', 'voiceChannelJoin', 'voiceChannelLeave', 'voiceChannelMove',
    'webhookReceived', 'userMessageDelete'
  ]);

  let eventType = evt.trigger || 'guildMemberAdd';
  let containsFilter = '';
  let customIdFilter = '';
  let triggerData = {};
  for (const a of flatActions) {
    if (eventTriggers.has(a.type)) {
      eventType = a.type;
      triggerData = a.data || {};
      if (a.data?.contains) containsFilter = a.data.contains;
      if (a.data?.customIdFilter) customIdFilter = a.data.customIdFilter;
      break;
    }
  }

  let code = '';
  code += "const { EmbedBuilder, MessageFlags, ActionRowBuilder, ButtonBuilder, ButtonStyle, StringSelectMenuBuilder, PermissionFlagsBits, ChannelType, WebhookClient, ActivityType } = require('discord.js');\n";
  code += "const http = require('http');\n";
  code += "const rolesMiddleware = require('../resources/middleground/roles.js');\n";
  code += "const dbMiddleware = require('../resources/middleground/database.js');\n\n";
  code += STUDIO_REPORT_FN;
  code += "module.exports = {\n";
  code += `  name: ${JSON.stringify(evt.name || 'event')},\n`;
  code += `  event: ${JSON.stringify(eventType === 'userMessageDelete' ? 'messageDelete' : eventType === 'webhookReceived' ? 'ready' : eventType)},\n`;
  code += "  async execute(arg1, arg2, client) {\n";
  code += "    const interaction = arg1?.isMessageComponent?.() ? arg1 : null;\n";
  code += "    const member = interaction?.member || (arg2?.user && arg2?.guild ? arg2 : (arg1?.user && arg1?.guild ? arg1 : null));\n";
  code += "    const message = arg1?.content !== undefined || arg1?.author ? arg1 : (arg2?.content !== undefined ? arg2 : null);\n";
  code += "    const guild = interaction?.guild || arg1?.guild || arg2?.guild || (arg1?.members && arg1?.channels ? arg1 : null);\n";
  code += "    const executorMember = member || message?.member || null;\n";
  code += "    let targetUserId = interaction?.user?.id || member?.id || message?.author?.id || arg1?.user?.id || arg1?.id || null;\n";
  code += "    let targetRoleId = arg1?.role?.id || (arg1?.permissions && arg1?.color !== undefined ? arg1.id : null);\n";
  code += "    let lastAffectedRoleId = targetRoleId;\n";
  code += "    let lastAffectedUserId = targetUserId;\n";
  code += "    const resolvedOptions = {};\n";
  if (eventType === 'guildBoost') {
    code += "    if (arg1?.premiumSince || !arg2?.premiumSince) return;\n";
  } else if (eventType === 'guildBoostRemove') {
    code += "    if (!arg1?.premiumSince || arg2?.premiumSince) return;\n";
  } else if (eventType === 'memberNicknameChanged') {
    code += "    if (arg1?.nickname === arg2?.nickname) return;\n";
    code += `    resolvedOptions['old_nickname'] = arg1?.nickname || '';\n`;
    code += `    resolvedOptions['new_nickname'] = arg2?.nickname || '';\n`;
  } else if (eventType === 'userMessageDelete') {
    code += "    if (!message || message.author?.bot || message.webhookId || message.applicationId) return;\n";
  } else if (eventType === 'voiceChannelJoin') {
    code += "    if (arg1?.channelId || !arg2?.channelId) return;\n";
  } else if (eventType === 'voiceChannelLeave') {
    code += "    if (!arg1?.channelId || arg2?.channelId) return;\n";
  } else if (eventType === 'voiceChannelMove') {
    code += "    if (!arg1?.channelId || !arg2?.channelId || arg1.channelId === arg2.channelId) return;\n";
  } else if (eventType === 'messageReactionAdd' || eventType === 'messageReactionRemove') {
    code += "    const __reaction = arg1;\n";
    code += "    const __reactUser = arg2;\n";
    code += "    targetUserId = __reactUser?.id || null;\n";
    code += "    message = __reaction?.message || null;\n";
    code += "    guild = __reaction?.message?.guild || null;\n";
    if (customIdFilter) {
      code += `    const __emojiName = (__reaction?.emoji?.name || '').toLowerCase();\n`;
      code += `    if (!__emojiName.includes(${JSON.stringify(customIdFilter.toLowerCase())})) return;\n`;
    }
  } else if (eventType === 'webhookReceived') {
    const __whPath = JSON.stringify(triggerData.webhookPath || '/webhook');
    const __whPort = Number(triggerData.port) || 3090;
    const __whSecret = triggerData.secretHeader ? JSON.stringify(triggerData.secretHeader) : '';
    code += `    const __whPath = ${__whPath};\n`;
    code += `    const __whPort = ${__whPort};\n`;
    code += `    const __whSecret = ${__whSecret};\n`;
    code += `    client.__webhookRoutes = client.__webhookRoutes || new Map();\n`;
    code += `    client.__webhookRoutes.set(${__whPath}, async (__whPayload) => {\n`;
    code += `      const guild = client.guilds.cache.first() || null;\n`;
    code += `      if (__whPayload && typeof __whPayload === 'object') {\n`;
    code += `        const __whFlatten = (obj, prefix) => {\n`;
    code += `          for (const [__k, __v] of Object.entries(obj)) {\n`;
    code += `            const __wk = prefix ? \`\${prefix}.${__k}\` : __k;\n`;
    code += `            resolvedOptions[\`__webhook_\${__wk}\`] = __v === null || typeof __v !== 'object' ? String(__v ?? '') : JSON.stringify(__v);\n`;
    code += `            if (__v && typeof __v === 'object') __whFlatten(__v, __wk);\n`;
    code += `          }\n`;
    code += `        };\n`;
    code += `        __whFlatten(__whPayload, '');\n`;
    code += `      }\n`;
    code += `      if (__whPayload && __whPayload.discord_id) { targetUserId = __whPayload.discord_id; lastAffectedUserId = __whPayload.discord_id; }\n`;
    code += `      else if (__whPayload && __whPayload.user_id) { targetUserId = __whPayload.user_id; lastAffectedUserId = __whPayload.user_id; }\n`;
    code += `    });\n`;
    code += `    if (!client.__webhookServer) {\n`;
    code += `      client.__webhookServer = http.createServer(async (req, res) => {\n`;
    code += `        try {\n`;
    code += `          const __url = new URL(req.url || '', 'http://localhost');\n`;
    code += `          const __handler = client.__webhookRoutes.get(__url.pathname);\n`;
    code += `          if (req.method === 'POST' && __handler) {\n`;
    code += `            let __body = '';\n`;
    code += `            for await (const __chunk of req) __body += __chunk;\n`;
    code += `            let __whPayload = {};\n`;
    code += `            try { __whPayload = JSON.parse(__body); } catch (_) { __whPayload = { raw: __body }; }\n`;
    code += `            if (__whSecret && req.headers['authorization'] !== __whSecret && req.headers['x-webhook-secret'] !== __whSecret) { res.writeHead(401); res.end('Unauthorized'); return; }\n`;
    code += `            res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ ok: true }));\n`;
    code += `            await __handler(__whPayload).catch(() => {});\n`;
    code += `          } else { res.writeHead(404); res.end('Not Found'); }\n`;
    code += `        } catch (_) { try { res.writeHead(500); res.end('Error'); } catch (__) {} }\n`;
    code += `      });\n`;
    code += `      client.__webhookServer.on('error', () => {});\n`;
    code += `      client.__webhookServer.listen(__whPort);\n`;
    code += `    }\n`;
  }
  code += "    if (interaction) {\n";
  code += "      resolvedOptions['custom_id'] = interaction.customId || '';\n";
  code += "      resolvedOptions['button_label'] = interaction.component?.label || '';\n";
  code += "      resolvedOptions['selected_values'] = Array.isArray(interaction.values) ? interaction.values.join(', ') : '';\n";
  code += "    }\n";

  if (containsFilter) {
    code += `    if (message?.content && !message.content.toLowerCase().includes(${JSON.stringify(containsFilter.toLowerCase())})) return;\n`;
  }
  code += buildFormatTextCode(true);

  for (let i = 0; i < flatActions.length; i++) {
    const a = flatActions[i];
    if (eventTriggers.has(a.type)) continue;
    const d = a.data || {};
    const indent = '    ';

    code += `${indent}try {\n`;
    switch (a.type) {
      case 'role_permission': {
        const ids = String(d.roleIds || '').split(',').map((s) => s.trim()).filter(Boolean);
        code += `${indent}if (!${JSON.stringify(ids)}.some(id => executorMember?.roles?.cache?.has(id))) return;\n`;
        break;
      }
      case 'add_role':
      case 'remove_role': {
        const op = a.type === 'add_role' ? 'add' : 'remove';
        const targetGuildId = String(d.guildId || '').trim();
        code += `${indent}{\n`;
        if (targetGuildId) {
          code += `${indent}  if (guild?.id === ${JSON.stringify(targetGuildId)}) {\n`;
          code += `${indent}    const __roleId = await __formatText(${JSON.stringify(d.roleId || '')}) || targetRoleId;\n`;
          code += `${indent}    lastAffectedRoleId = __roleId;\n`;
          code += `${indent}    const __m = executorMember || (targetUserId && guild ? await guild.members.fetch(targetUserId).catch(() => null) : null);\n`;
          code += `${indent}    if (__m && __roleId) await __m.roles.${op}(__roleId).catch(() => null);\n`;
          code += `${indent}  }\n`;
        } else {
          code += `${indent}  const __roleId = await __formatText(${JSON.stringify(d.roleId || '')}) || targetRoleId;\n`;
          code += `${indent}  lastAffectedRoleId = __roleId;\n`;
          code += `${indent}  const __m = executorMember || (targetUserId && guild ? await guild.members.fetch(targetUserId).catch(() => null) : null);\n`;
          code += `${indent}  if (__m && __roleId) await __m.roles.${op}(__roleId).catch(() => null);\n`;
        }
        code += `${indent}}\n`;
        break;
      }
      case 'sticky_message': {
        code += `${indent}{\n`;
        code += `${indent}  const __chId = await __formatText(${JSON.stringify(d.channelId || '')});\n`;
        code += `${indent}  const __title = await __formatText(${JSON.stringify(d.title || '\uD83D\uDCCC Sticky Message')});\n`;
        code += `${indent}  const __body = await __formatText(${JSON.stringify(d.message || '')});\n`;
        code += `${indent}  const __isBoot = Boolean(arg1?.user && arg1?.channels);\n`;
        code += `${indent}  if (!__isBoot && (!message || message.author?.bot || message.channelId !== __chId)) return;\n`;
        code += `${indent}  if (__chId && __body) {\n`;
        code += `${indent}    client.__stickyMessages = client.__stickyMessages || new Map();\n`;
        code += `${indent}    const __ch = guild ? guild.channels.cache.get(__chId) : (client?.channels?.cache?.get(__chId) || await client?.channels?.fetch(__chId).catch(() => null));\n`;
        code += `${indent}    if (__ch && __ch.send) {\n`;
        code += `${indent}      const __content = \`**\${__title}**\\n\\n\${__body}\`;\n`;
        code += `${indent}      // Delete sticky messages left over from previous bot runs\n`;
        code += `${indent}      try {\n`;
        code += `${indent}        const __recent = await __ch.messages.fetch({ limit: 50 }).catch(() => null);\n`;
        code += `${indent}        if (__recent) {\n`;
        code += `${indent}          for (const __old of __recent.values()) {\n`;
        code += `${indent}            if (__old.author?.id === client.user?.id && typeof __old.content === 'string' && __old.content.startsWith(\`**\${__title}**\`)) {\n`;
        code += `${indent}              await __old.delete().catch(() => null);\n`;
        code += `${indent}            }\n`;
        code += `${indent}          }\n`;
        code += `${indent}        }\n`;
        code += `${indent}      } catch (_) {}\n`;
        code += `${indent}      const __sent = await __ch.send({ content: __content, allowedMentions: { parse: ['users', 'roles'] } }).catch(() => null);\n`;
        code += `${indent}      if (__sent) client.__stickyMessages.set(__chId, __sent.id);\n`;
        code += `${indent}    }\n`;
        code += `${indent}  }\n`;
        code += `${indent}}\n`;
        break;
      }
      case 'send_channel_message':
      case 'send_message': {
        code += `${indent}{\n`;
        code += `${indent}  const __msg = await __formatText(${JSON.stringify(d.message || '')});\n`;
        code += `${indent}  const __chId = await __formatText(${JSON.stringify(d.channelId || '')}) || message?.channelId;\n`;
        code += `${indent}  const __ch = __chId ? (guild ? guild.channels.cache.get(__chId) : client?.channels?.cache?.get(__chId)) : null;\n`;
        code += `${indent}  if (__ch && __ch.send && __msg) await __ch.send({ content: __msg, allowedMentions: { parse: ['users', 'roles'] } }).catch(() => null);\n`;
        code += `${indent}}\n`;
        break;
      }
      case 'send_dm': {
        const res = compileDmContainer(flatActions, i, indent);
        code += res.code;
        i = res.nextIndex;
        break;
      }
      case 'send_role_buttons': {
        const res = compileButtonPanelContainer(flatActions, i, indent, true);
        code += res.code;
        i = res.nextIndex;
        break;
      }
      case 'send_dropdown_menu': {
        const res = compileDropdownPanelContainer(flatActions, i, indent, true);
        code += res.code;
        i = res.nextIndex;
        break;
      }
      case 'modalSubmit': {
        const modalStopTypes = new Set([
          'guildMemberAdd', 'guildMemberRemove', 'guildMemberUpdate',
          'guildBanAdd', 'guildBanRemove', 'messageCreate', 'messageUpdate',
          'messageDelete', 'channelCreate', 'channelDelete', 'roleCreate',
          'roleDelete', 'voiceStateUpdate', 'guildBoost', 'guildBoostRemove', 'ready',
          'buttonClick', 'dropdownSelect', 'messageReactionAdd', 'messageReactionRemove',
          'memberNicknameChanged', 'voiceChannelJoin', 'voiceChannelLeave', 'voiceChannelMove',
          'webhookReceived', 'modalSubmit'
        ]);
        const modalChildren = [];
        let m = i + 1;
        while (m < flatActions.length && !modalStopTypes.has(flatActions[m].type)) {
          modalChildren.push(flatActions[m]);
          m++;
        }
        const customIdKey = JSON.stringify(String(d.customIdFilter || '').trim() || '*');
        code += `${indent}client.__customModals = client.__customModals || new Map();\n`;
        code += `${indent}client.__customModals.set(${customIdKey}, async (modalInteraction) => {\n`;
        code += `${indent}  const guild = modalInteraction.guild;\n`;
        code += `${indent}  const executorMember = modalInteraction.member;\n`;
        code += `${indent}  let targetUserId = modalInteraction.user.id;\n`;
        code += `${indent}  let lastAffectedUserId = targetUserId;\n`;
        code += `${indent}  let targetRoleId = null;\n`;
        code += `${indent}  let lastAffectedRoleId = null;\n`;
        code += `${indent}  const resolvedOptions = {};\n`;
        code += `${indent}  const interaction = modalInteraction;\n`;
        code += `${indent}  const message = null;\n`;
        code += `${indent}  const arg1 = modalInteraction;\n`;
        code += buildFormatTextCode(true);
        code += `${indent}  resolvedOptions['custom_id'] = modalInteraction.customId || '';\n`;
        code += `${indent}  try { resolvedOptions['field_1'] = modalInteraction.fields.getTextInputValue('field_1') || ''; } catch (_) { resolvedOptions['field_1'] = ''; }\n`;
        code += `${indent}  try { resolvedOptions['field_2'] = modalInteraction.fields.getTextInputValue('field_2') || ''; } catch (_) { resolvedOptions['field_2'] = ''; }\n`;
        code += `${indent}  try { resolvedOptions['field_3'] = modalInteraction.fields.getTextInputValue('field_3') || ''; } catch (_) { resolvedOptions['field_3'] = ''; }\n`;
        code += `${indent}  try { resolvedOptions['field_4'] = modalInteraction.fields.getTextInputValue('field_4') || ''; } catch (_) { resolvedOptions['field_4'] = ''; }\n`;
        code += `${indent}  try { resolvedOptions['field_5'] = modalInteraction.fields.getTextInputValue('field_5') || ''; } catch (_) { resolvedOptions['field_5'] = ''; }\n`;
        const childCode = compileBlock(modalChildren, `${indent}  `, true);
        if (childCode) code += childCode;
        code += `${indent}  if (!modalInteraction.replied && !modalInteraction.deferred) await modalInteraction.reply({ content: 'Submitted!', flags: MessageFlags.Ephemeral }).catch(() => null);\n`;
        code += `${indent}});\n`;
        i = m - 1;
        break;
      }
      case 'create_embed': {
        const res = compileEmbedContainer(flatActions, i, indent, true);
        code += res.code;
        i = res.nextIndex;
        break;
      }
      case 'kick_member':
      case 'ban_member': {
        const method = a.type === 'kick_member' ? 'kick' : 'ban';
        code += `${indent}{\n`;
        code += `${indent}  const __m = executorMember || (targetUserId && guild ? await guild.members.fetch(targetUserId).catch(() => null) : null);\n`;
        code += `${indent}  if (__m) await __m.${method}(${a.type === 'ban_member' ? `{ reason: ${JSON.stringify(d.reason || 'Event trigger')} }` : JSON.stringify(d.reason || 'Event trigger')}).catch(() => null);\n`;
        code += `${indent}}\n`;
        break;
      }

      case 'timeout_member': {
        code += `${indent}const __reason = await __formatText(${JSON.stringify(d.reason || 'Event trigger')});\n`;
        code += `${indent}if (executorMember) await executorMember.timeout(${(Number(d.minutes) || 1) * 60000}, __reason).catch(() => null);\n`;
        break;
      }
      case 'set_nickname': {
        code += `${indent}const __nick = await __formatText(${JSON.stringify(d.nickname || '')});\n`;
        code += `${indent}if (executorMember) await executorMember.setNickname(__nick || null).catch(() => null);\n`;
        break;
      }
      case 'db_set': {
        const mode = String(d.mode || 'set');
        if (mode === 'inc' || mode === 'dec') {
          code += `${indent}{\n`;
          code += `${indent}  const __cur = Number(dbMiddleware.get(${JSON.stringify(d.table)}, await __formatText(${JSON.stringify(d.key)}), '0')) || 0;\n`;
          code += `${indent}  const __delta = Number(await __formatText(${JSON.stringify(d.value)})) || 0;\n`;
          code += `${indent}  dbMiddleware.set(${JSON.stringify(d.table)}, await __formatText(${JSON.stringify(d.key)}), String(${mode === 'inc' ? '__cur + __delta' : '__cur - __delta'}), 'set');\n`;
          code += `${indent}}\n`;
        } else {
          code += `${indent}dbMiddleware.set(${JSON.stringify(d.table)}, await __formatText(${JSON.stringify(d.key)}), await __formatText(${JSON.stringify(d.value)}), ${JSON.stringify(d.mode)});\n`;
        }
        break;
      }
      case 'db_get': {
        code += `${indent}resolvedOptions[${JSON.stringify(d.varName)}] = dbMiddleware.get(${JSON.stringify(d.table)}, await __formatText(${JSON.stringify(d.key)}), ${JSON.stringify(d.defaultValue)});\n`;
        break;
      }
      case 'toggle_role': {
        const addTpl = d.addMsg || d.replyMsg || 'Added {role} to yourself!';
        const remTpl = d.removeMsg || d.replyMsg || 'Removed {role} from yourself!';
        code += `${indent}{\n`;
        code += `${indent}  const __roleId = await __formatText(${JSON.stringify(d.roleId || '')}) || targetRoleId;\n`;
        code += `${indent}  lastAffectedRoleId = __roleId;\n`;
        code += `${indent}  const __m = executorMember || (targetUserId && guild ? await guild.members.fetch(targetUserId).catch(() => null) : null);\n`;
        code += `${indent}  if (__m && __roleId) {\n`;
        code += `${indent}    const __had = __m.roles.cache.has(__roleId);\n`;
        code += `${indent}    if (__had) await __m.roles.remove(__roleId).catch(() => null);\n`;
        code += `${indent}    else await __m.roles.add(__roleId).catch(() => null);\n`;
        code += `${indent}    if (interaction && !interaction.replied && !interaction.deferred) {\n`;
        code += `${indent}      const __replyStr = await __formatText(__had ? ${JSON.stringify(remTpl)} : ${JSON.stringify(addTpl)});\n`;
        code += `${indent}      await (interaction.deferred && !interaction.replied ? interaction.editReply : interaction.reply).call(interaction, { content: __replyStr, allowedMentions: { parse: [] }, flags: MessageFlags.Ephemeral }).catch(() => null);\n`;
        code += `${indent}    }\n`;
        code += `${indent}  }\n`;
        code += `${indent}}\n`;
        break;
      }
      case 'lock_channel': {
        const mins = Number(d.minutes) || 0;
        code += `${indent}{\n`;
        code += `${indent}  const __chId = await __formatText(${JSON.stringify(d.channelId || '')}) || message?.channelId;\n`;
        code += `${indent}  const __ch = guild?.channels?.cache?.get(__chId) || (guild && __chId ? await guild.channels.fetch(__chId).catch(() => null) : null);\n`;
        code += `${indent}  const __reason = await __formatText(${JSON.stringify(d.reason || 'Channel locked')});\n`;
        code += `${indent}  if (__ch && __ch.permissionOverwrites && guild?.roles?.everyone) {\n`;
        code += `${indent}    await __ch.permissionOverwrites.edit(guild.roles.everyone, { SendMessages: false, SendMessagesInThreads: false, AddReactions: false, Connect: false, Speak: false }, { reason: __reason }).catch(() => null);\n`;
        if (mins > 0) {
          code += `${indent}    setTimeout(async () => {\n`;
          code += `${indent}      await __ch.permissionOverwrites.edit(guild.roles.everyone, { SendMessages: null, SendMessagesInThreads: null, AddReactions: null, Connect: null, Speak: null }, { reason: 'Lockdown timer expired' }).catch(() => null);\n`;
          code += `${indent}      if (__ch.send) await __ch.send('🔓 **Lockdown has ended.**').catch(() => null);\n`;
          code += `${indent}    }, ${mins * 60000});\n`;
        }
        code += `${indent}  }\n`;
        code += `${indent}}\n`;
        break;
      }
      case 'unlock_channel': {
        code += `${indent}{\n`;
        code += `${indent}  const __chId = await __formatText(${JSON.stringify(d.channelId || '')}) || message?.channelId;\n`;
        code += `${indent}  const __ch = guild?.channels?.cache?.get(__chId) || (guild && __chId ? await guild.channels.fetch(__chId).catch(() => null) : null);\n`;
        code += `${indent}  const __reason = await __formatText(${JSON.stringify(d.reason || 'Channel unlocked')});\n`;
        code += `${indent}  if (__ch && __ch.permissionOverwrites && guild?.roles?.everyone) {\n`;
        code += `${indent}    await __ch.permissionOverwrites.edit(guild.roles.everyone, { SendMessages: null, SendMessagesInThreads: null, AddReactions: null, Connect: null, Speak: null }, { reason: __reason }).catch(() => null);\n`;
        code += `${indent}  }\n`;
        code += `${indent}}\n`;
        break;
      }
      case 'db_sql_query': {
        code += `${indent}const __res = dbMiddleware.query(await __formatText(${JSON.stringify(d.query)}), ${JSON.stringify(d.params || '')}.split(',').map(s => await __formatText(s.trim())).filter(Boolean));\n`;
        code += `${indent}if (${JSON.stringify(d.varName)}) resolvedOptions[${JSON.stringify(d.varName)}] = __res.rows;\n`;
        break;
      }
      case 'db_delete': {
        code += `${indent}dbMiddleware.delete(${JSON.stringify(d.table)}, await __formatText(${JSON.stringify(d.key)}));\n`;
        break;
      }
      case 'wait': {
        code += `${indent}await new Promise((r) => setTimeout(r, ${(Number(d.seconds) || 1) * 1000}));\n`;
        break;
      }
      default:
        code += compileExtraAction(a, indent, true);
        break;
    }
    code += `${indent}} catch (__studioErr) { __studioReport(__studioErr, ${i}, ${JSON.stringify(a.label || a.type)}, 'Event'); }\n`;
}
if (eventType === 'webhookReceived') code += "    };\n";
code += "  }\n";
code += "};\n";
return code;
}
module.exports = { compileCommandToJS, compileEventToJS };


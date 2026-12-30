// Every word in the app, in four languages: [English, French, Chinese, Spanish]
export const LANGS = { en: "English", fr: "Français", zh: "中文", es: "Español" };
const T = {
  signout: ["Sign out", "Se déconnecter", "退出登录", "Cerrar sesión"],
  loading: ["Loading…", "Chargement…", "加载中…", "Cargando…"],
  heroH: ["Leave tasks on each other's desks", "Laissez des tâches sur le bureau de chacun", "把任务贴到彼此的桌子上", "Deja tareas en el escritorio de cada uno"],
  heroP: ["Cubicle is a simple task app for small teams. Send a sticky note, see who is busy, and mark it done.", "Cubicle est une appli de tâches simple pour les petites équipes. Envoyez une note, voyez qui est occupé, puis marquez-la terminée.", "Cubicle 是为小团队设计的简单任务应用。发一张便利贴,看看谁在忙,完成后打个勾。", "Cubicle es una app de tareas sencilla para equipos pequeños. Envía una nota, mira quién está ocupado y márcala como hecha."],
  heroInv: ["You've been invited to a group. Sign in to join.", "Vous êtes invité à un groupe. Connectez-vous pour le rejoindre.", "有人邀请你加入群组。请登录后加入。", "Te han invitado a un grupo. Inicia sesión para unirte."],
  heroNote: ["Can you cover the 6 am session Friday?", "Peux-tu prendre la séance de 6 h vendredi ?", "周五早上 6 点的课能代一下吗?", "¿Puedes cubrir la sesión de las 6 del viernes?"],
  signin: ["Sign in with Google", "Se connecter avec Google", "使用 Google 登录", "Iniciar sesión con Google"],
  desk: ["My desk", "Mon bureau", "我的桌子", "Mi escritorio"],
  send: ["Send a note", "Envoyer une note", "发便利贴", "Enviar una nota"],
  groups: ["Groups", "Groupes", "群组", "Grupos"],
  free: ["Free", "Libre", "有空", "Libre"], busy: ["Busy", "Occupé", "忙碌", "Con trabajo"], buried: ["Very busy", "Débordé", "非常忙", "Muy ocupado"],
  toDo: ["{n} to do", "{n} à faire", "{n} 项待办", "{n} por hacer"],
  overdue: ["{n} overdue", "{n} en retard", "{n} 项逾期", "{n} atrasadas"],
  clear: ["Nothing to do. Your desk is clear.", "Rien à faire. Votre bureau est vide.", "没有待办事项,桌面很干净。", "Nada pendiente. Tu escritorio está vacío."],
  clearO: ["Nothing on this desk right now.", "Rien sur ce bureau pour l'instant.", "这张桌子上暂时没有任务。", "No hay nada en este escritorio ahora."],
  tray: ["Bigger tasks", "Tâches plus importantes", "较大的任务", "Tareas más grandes"],
  addPh: ["Add a to-do for yourself…", "Ajouter une tâche pour vous…", "给自己加一项待办…", "Añade una tarea para ti…"],
  add: ["Add", "Ajouter", "添加", "Añadir"],
  added: ["Added to your desk", "Ajoutée à votre bureau", "已贴到你的桌子上", "Añadida a tu escritorio"],
  finished: ["Finished or not doing", "Terminées ou non faites", "已完成或不做", "Terminadas o descartadas"], none: ["Nothing here yet.", "Rien ici pour l'instant.", "这里还没有内容。", "Aún no hay nada aquí."],
  from: ["from {x}", "de {x}", "来自 {x}", "de {x}"], mine: ["your note", "votre note", "你的便利贴", "tu nota"],
  you: ["You", "Vous", "你", "Tú"], someone: ["Someone", "Quelqu'un", "某人", "Alguien"],
  due: ["Due {x}", "Échéance : {x}", "截止:{x}", "Vence {x}"], late: ["Overdue", "En retard", "已逾期", "Atrasada"],
  re: ["Replying to {x}", "Réponse à {x}", "回复 {x}", "Respuesta a {x}"],
  w0: ["Get started in 3 steps", "Commencez en 3 étapes", "三步开始使用", "Empieza en 3 pasos"],
  w1: ["Make a group and invite someone", "Créez un groupe et invitez quelqu'un", "创建群组并邀请一个人", "Crea un grupo e invita a alguien"],
  w2: ["Send a teammate a note", "Envoyez une note à un collègue", "给队友发一张便利贴", "Envía una nota a un compañero"],
  w3: ["Answer a note", "Répondez à une note", "处理一张便利贴", "Responde a una nota"],
  w3h: ["Tap a note on your desk, then pick In progress, Done or Not doing it.", "Touchez une note, puis choisissez En cours, Terminé ou Je ne le fais pas.", "点桌上的便利贴,然后选择“进行中”“完成”或“不做”。", "Toca una nota y elige En curso, Hecha o No lo haré."],
  start: ["Start", "Commencer", "开始", "Empezar"], hide: ["Hide", "Masquer", "隐藏", "Ocultar"],
  invH: ["You're invited to a group", "Vous êtes invité à un groupe", "有人邀请你加入群组", "Te han invitado a un grupo"],
  invP: ["People in the group will see your name and the notes on your group desk.", "Les membres verront votre nom et les notes de votre bureau dans ce groupe.", "群组成员会看到你的名字,以及你在群组桌子上的便利贴。", "Las personas del grupo verán tu nombre y las notas de tu escritorio en el grupo."],
  join: ["Join", "Rejoindre", "加入", "Unirme"], no: ["Not now", "Pas maintenant", "暂不", "Ahora no"],
  joined: ["You joined {x}", "Vous avez rejoint {x}", "你已加入 {x}", "Te uniste a {x}"], badCode: ["No group has that code", "Aucun groupe n'a ce code", "没有群组使用这个邀请码", "Ningún grupo tiene ese código"],
  grpP: ["Everyone in a group can send notes to each other.", "Les membres d'un groupe peuvent s'envoyer des notes.", "群组里的每个人都可以互相发便利贴。", "Todos en un grupo pueden enviarse notas."],
  mkH: ["Make a new group", "Créer un groupe", "创建新群组", "Crear un grupo"], mkPh: ["Group name, like Design team", "Nom, par exemple Équipe design", "群组名称,例如:设计团队", "Nombre, por ejemplo Equipo de diseño"], create: ["Create", "Créer", "创建", "Crear"],
  jnH: ["Join with a code", "Rejoindre avec un code", "用邀请码加入", "Unirse con un código"], jnPh: ["6-character code", "Code de 6 caractères", "6 位邀请码", "Código de 6 caracteres"],
  made: ["Group made. Now invite someone.", "Groupe créé. Invitez quelqu'un.", "群组已创建,现在邀请别人吧。", "Grupo creado. Ahora invita a alguien."],
  people: ["People: {n}", "Membres : {n}", "成员:{n}", "Personas: {n}"], all: ["All groups", "Tous les groupes", "所有群组", "Todos los grupos"],
  invite: ["Invite someone", "Inviter quelqu'un", "邀请别人", "Invitar a alguien"], copied: ["Invite link copied. Paste it in a message.", "Lien copié. Collez-le dans un message.", "邀请链接已复制,粘贴到消息里即可。", "Enlace copiado. Pégalo en un mensaje."],
  invText: ["Join my group \"{x}\" on Cubicle:", "Rejoins mon groupe « {x} » sur Cubicle :", "加入我在 Cubicle 上的群组“{x}”:", "Únete a mi grupo «{x}» en Cubicle:"],
  orCode: ["Or share this code:", "Ou partagez ce code :", "或分享这个邀请码:", "O comparte este código:"],
  tapDesk: ["Tap a person to see their desk or send them a note.", "Touchez une personne pour voir son bureau ou lui envoyer une note.", "点一个人,查看他的桌子或发便利贴。", "Toca a una persona para ver su escritorio o enviarle una nota."],
  alone: ["You're the only one here. Invite someone to start.", "Vous êtes seul ici. Invitez quelqu'un pour commencer.", "这里只有你一个人。邀请别人开始吧。", "Solo estás tú. Invita a alguien para empezar."],
  recent: ["Recent notes", "Notes récentes", "最近的便利贴", "Notas recientes"], noNotes: ["No notes yet.", "Aucune note pour l'instant.", "还没有便利贴。", "Aún no hay notas."],
  seen: ["Everyone in this group can see these notes.", "Tous les membres du groupe voient ces notes.", "群组里的每个人都能看到这些便利贴。", "Todos en este grupo pueden ver estas notas."],
  leave: ["Leave group", "Quitter le groupe", "退出群组", "Salir del grupo"], again: ["Tap again to confirm", "Touchez encore pour confirmer", "再点一次确认", "Toca otra vez para confirmar"], left: ["You left the group", "Vous avez quitté le groupe", "你已退出群组", "Saliste del grupo"],
  deskOf: ["{x}'s desk", "Bureau de {x}", "{x} 的桌子", "Escritorio de {x}"], sendTo: ["Send {x} a note", "Envoyer une note à {x}", "给 {x} 发便利贴", "Enviar una nota a {x}"], back: ["Back", "Retour", "返回", "Volver"],
  to: ["Who is it for?", "Pour qui ?", "发给谁?", "¿Para quién?"], meOnly: ["Me (private)", "Moi (privé)", "我自己(私密)", "Yo (privado)"],
  small: ["Quick note", "Note rapide", "便利贴", "Nota rápida"], big: ["Bigger task", "Tâche importante", "较大的任务", "Tarea grande"],
  title: ["Title", "Titre", "标题", "Título"], what: ["What do you need?", "De quoi avez-vous besoin ?", "需要做什么?", "¿Qué necesitas?"], colour: ["Colour", "Couleur", "颜色", "Color"], dueL: ["Due date (optional)", "Échéance (facultatif)", "截止日期(可选)", "Fecha límite (opcional)"],
  cancel: ["Cancel", "Annuler", "取消", "Cancelar"], sendB: ["Send", "Envoyer", "发送", "Enviar"], sent: ["Sent to {x}", "Envoyée à {x}", "已发送给 {x}", "Enviada a {x}"], write: ["Write something first", "Écrivez d'abord quelque chose", "请先写点内容", "Escribe algo primero"], needT: ["Add a title first", "Ajoutez d'abord un titre", "请先填写标题", "Añade primero un título"],
  close: ["Close", "Fermer", "关闭", "Cerrar"], del: ["Delete", "Supprimer", "删除", "Eliminar"], doneB: ["Done", "Terminé", "完成", "Hecha"],
  filed: ["Nice, that's done", "Bravo, c'est terminé", "很好,已完成", "Bien, ya está hecha"], deleted: ["Note deleted", "Note supprimée", "便利贴已删除", "Nota eliminada"],
  ask: ["What's happening with this note?", "Où en est cette note ?", "这项任务进展如何?", "¿Cómo va esta nota?"],
  doing: ["In progress", "En cours", "进行中", "En curso"], declined: ["Not doing it", "Je ne le fais pas", "不做", "No lo haré"],
  marked: ["Marked in progress", "Marquée en cours", "已标为进行中", "Marcada en curso"], passed: ["Marked as not doing it", "Marquée comme non faite", "已标为不做", "Marcada como no se hará"], cleared: ["Moved back to your desk", "Remise sur votre bureau", "已放回你的桌子", "De vuelta en tu escritorio"],
  err: ["That didn't work. Check your internet and try again.", "Cela n'a pas fonctionné. Vérifiez votre connexion et réessayez.", "操作失败。请检查网络后重试。", "No funcionó. Revisa tu conexión e inténtalo de nuevo."],
};
// Full-width punctuation reads better in Chinese
const FULL = { ",": "\uFF0C", ":": "\uFF1A", "?": "\uFF1F", "(": "\uFF08", ")": "\uFF09" };
for (const k in T) T[k][2] = T[k][2].replace(/[,:?()]/g, (c) => FULL[c]);
const ORDER = Object.keys(LANGS);
export function pickLang() {
  let l; try { l = localStorage.getItem("cubicle-lang"); } catch {}
  if (!LANGS[l]) l = (navigator.language || "en").slice(0, 2);
  return LANGS[l] ? l : "en";
}
export const text = (lang, key, v = {}) => T[key][ORDER.indexOf(lang)].replace(/\{(\w)\}/g, (_, k) => v[k] ?? "");

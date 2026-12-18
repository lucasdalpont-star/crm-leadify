export interface EmojiCategory {
  id: string;
  label: string;
  icon: string;
  emojis: string[];
  keywords: Record<string, string>;
}

const split = (chars: string): string[] =>
  Array.from(new Intl.Segmenter().segment(chars), (s) => s.segment).filter((s) => s.trim() !== "");

export const EMOJI_CATEGORIES: EmojiCategory[] = [
  {
    id: "faces",
    label: "Carinhas",
    icon: "😀",
    emojis: split(
      "😀😃😄😁😆😅😂🤣🥲😊😇🙂🙃😉😌😍🥰😘😗😙😚😋😛😜🤪😝🤑🤗🤭🤫🤔🤐🤨😐😑😶😏😒🙄😬🤥😌😔😪🤤😴😷🤒🤕🤢🤮🤧🥵🥶🥴😵🤯🤠🥳😎🤓🧐😕😟🙁☹️😮😯😲😳🥺😦😧😨😰😥😢😭😱😖😣😞😓😩😫🥱😤😡😠🤬😈👿💀☠️💩🤡👻👽🤖",
    ),
    keywords: {
      "😀": "feliz sorriso",
      "😂": "rir risada chorar",
      "🤣": "rir risada",
      "😍": "amor apaixonado",
      "😘": "beijo",
      "😭": "chorar triste",
      "😡": "raiva bravo",
      "😎": "legal oculos",
      "🤔": "pensando duvida",
      "😴": "sono dormir",
      "🥰": "amor carinho",
      "😊": "feliz",
      "🙄": "tedio",
      "😢": "triste",
    },
  },
  {
    id: "gestures",
    label: "Gestos e pessoas",
    icon: "👍",
    emojis: split(
      "👍👎👌🤌🤏✌️🤞🤟🤘🤙👈👉👆👇☝️✋🤚🖐️🖖👋🤝🙏✍️💪🦾🙌👏🤲👐🫶🫡🫰🙋🙆🙅🤷🤦🙇🧑‍💻👨‍💼👩‍💼👶🧒👦👧👨👩🧓👴👵",
    ),
    keywords: {
      "👍": "joinha ok positivo curtir",
      "👎": "negativo",
      "👏": "palmas parabens",
      "🙏": "obrigado por favor rezar",
      "💪": "forca",
      "🤝": "acordo aperto de mao",
      "👋": "oi tchau ola",
      "🙌": "comemorar",
      "👌": "ok perfeito",
    },
  },
  {
    id: "hearts",
    label: "Corações e símbolos",
    icon: "❤️",
    emojis: split(
      "❤️🧡💛💚💙💜🖤🤍🤎💔❣️💕💞💓💗💖💘💝💯💢💥💫💦💨🕳️💬🗯️💭💤✅❌❓❗⚠️🔥⭐🌟✨⚡🎉🎊🎁🏆🥇",
    ),
    keywords: {
      "❤️": "coracao amor",
      "🔥": "fogo quente",
      "✅": "certo feito confirmado",
      "❌": "errado cancelar",
      "🎉": "festa parabens",
      "💯": "cem perfeito",
      "⭐": "estrela",
      "⚠️": "atencao aviso",
      "🏆": "trofeu",
    },
  },
  {
    id: "animals",
    label: "Animais e natureza",
    icon: "🐶",
    emojis: split(
      "🐶🐱🐭🐹🐰🦊🐻🐼🐨🐯🦁🐮🐷🐸🐵🙈🙉🙊🐔🐧🐦🐤🦆🦅🦉🐺🐴🦄🐝🦋🐌🐞🐢🐍🐙🐠🐬🐳🌸🌹🌻🌼🌷🌱🌳🌴🌵🍀🌈☀️🌙⛅☁️🌧️❄️🌊",
    ),
    keywords: {
      "🐶": "cachorro cao",
      "🐱": "gato",
      "🌈": "arco iris",
      "☀️": "sol",
      "🌹": "rosa flor",
    },
  },
  {
    id: "food",
    label: "Comida",
    icon: "🍕",
    emojis: split(
      "🍎🍊🍋🍌🍉🍇🍓🍒🍑🥭🍍🥥🥑🍅🥕🌽🥔🍞🧀🥚🍳🥓🍔🍟🍕🌭🥪🌮🌯🍝🍜🍣🍤🍦🍩🍪🎂🍰🍫🍿☕🍵🍺🍷🥂🍸🥤",
    ),
    keywords: {
      "☕": "cafe",
      "🍕": "pizza",
      "🍺": "cerveja",
      "🍰": "bolo",
      "🎂": "bolo aniversario",
    },
  },
  {
    id: "activities",
    label: "Atividades e objetos",
    icon: "⚽",
    emojis: split(
      "⚽🏀🏈⚾🎾🏐🎱🏓🎮🎯🎲🎵🎶🎤🎧📱📞☎️💻🖥️⌨️🖨️📷📹🎥📺⏰⌚📅📆📌📎📁📂📝✏️📧📨💼💰💵💳🏠🏢🚗✈️🚀🔑🔒🔓💡🔔",
    ),
    keywords: {
      "📱": "celular telefone",
      "💻": "computador notebook",
      "💰": "dinheiro",
      "📅": "calendario data",
      "🚀": "foguete",
      "💡": "ideia",
      "📞": "telefone ligar",
      "📧": "email",
      "💼": "trabalho pasta",
    },
  },
];

export const REACTION_EMOJIS = ["👍", "❤️", "😂", "😮", "😢", "🙏"] as const;

function normalize(value: string): string {
  return value.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
}

export function searchEmojis(query: string, categories: readonly EmojiCategory[]): string[] {
  const needle = normalize(query);
  if (needle === "") return [];
  const found = new Set<string>();
  for (const category of categories) {
    const label = normalize(category.label);
    for (const emoji of category.emojis) {
      const words = normalize(category.keywords[emoji] ?? "");
      if (emoji === query.trim() || words.includes(needle) || label.includes(needle))
        found.add(emoji);
    }
  }
  return [...found];
}

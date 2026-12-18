"use client";

import { Smile } from "lucide-react";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/Popover";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import { EMOJI_CATEGORIES, searchEmojis } from "./emojiData";
import { browserStorage, pushRecent, readRecent, writeRecent } from "./recentEmoji";
import { WA_STRINGS } from "./strings";

const RECENT_ID = "recent";

function EmojiGrid({
  emojis,
  onPick,
}: {
  emojis: readonly string[];
  onPick: (emoji: string) => void;
}): React.ReactNode {
  return (
    <div className="grid grid-cols-8 gap-0.5">
      {emojis.map((emoji) => (
        <button
          key={emoji}
          type="button"
          aria-label={emoji}
          onClick={() => onPick(emoji)}
          className="flex h-8 w-8 items-center justify-center rounded text-xl hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {emoji}
        </button>
      ))}
    </div>
  );
}

function PickerBody({ onPick }: { onPick: (emoji: string) => void }): React.ReactNode {
  const [query, setQuery] = useState("");
  const [recent, setRecent] = useState(() => readRecent(browserStorage()));
  const [active, setActive] = useState(recent.length > 0 ? RECENT_ID : EMOJI_CATEGORIES[0]?.id);
  const results = useMemo(() => searchEmojis(query, EMOJI_CATEGORIES), [query]);
  const searching = query.trim() !== "";
  const category = EMOJI_CATEGORIES.find((c) => c.id === active);
  const shown = searching ? results : active === RECENT_ID ? recent : (category?.emojis ?? []);

  function pick(emoji: string): void {
    const next = pushRecent(recent, emoji);
    setRecent(next);
    writeRecent(browserStorage(), next);
    onPick(emoji);
  }

  return (
    <div className="space-y-2">
      <Input
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder={WA_STRINGS.emojiSearch}
        aria-label={WA_STRINGS.emojiSearch}
      />
      {!searching && (
        <Tabs value={active ?? ""} onValueChange={setActive}>
          <TabsList aria-label={WA_STRINGS.emoji} className="flex gap-1">
            {recent.length > 0 && (
              <CategoryTab
                id={RECENT_ID}
                label={WA_STRINGS.emojiRecent}
                icon="🕘"
                active={active === RECENT_ID}
              />
            )}
            {EMOJI_CATEGORIES.map((c) => (
              <CategoryTab
                key={c.id}
                id={c.id}
                label={c.label}
                icon={c.icon}
                active={active === c.id}
              />
            ))}
          </TabsList>
        </Tabs>
      )}
      <div className="h-48 overflow-y-auto">
        {shown.length === 0 ? (
          <p className="p-2 text-sm text-muted-foreground">{WA_STRINGS.emojiEmpty}</p>
        ) : (
          <EmojiGrid emojis={shown} onPick={pick} />
        )}
      </div>
    </div>
  );
}

function CategoryTab({
  id,
  label,
  icon,
  active,
}: {
  id: string;
  label: string;
  icon: string;
  active: boolean;
}): React.ReactNode {
  return (
    <TabsTrigger
      value={id}
      aria-label={label}
      className={cn(
        "h-8 w-8 justify-center rounded text-base hover:bg-accent",
        active && "bg-accent",
      )}
    >
      {icon}
    </TabsTrigger>
  );
}

export function EmojiPicker({
  onPick,
  disabled = false,
}: {
  onPick: (emoji: string) => void;
  disabled?: boolean;
}): React.ReactNode {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={disabled}
          aria-label={WA_STRINGS.emoji}
          className="h-9 w-9 px-0"
        >
          <Smile aria-hidden="true" className="h-5 w-5" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" side="top" className="w-[19rem] max-w-[calc(100vw-1rem)]">
        <PickerBody onPick={onPick} />
      </PopoverContent>
    </Popover>
  );
}

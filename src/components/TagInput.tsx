import { useId, useState, type KeyboardEvent } from "react";
import { normalizeTag } from "../planner/exclusions";

interface TagInputProps {
  label: string;
  tags: string[];
  onChange: (tags: string[]) => void;
  placeholder?: string;
}

/** A text box that turns what you type into removable tags (Enter or comma to add). */
export function TagInput({ label, tags, onChange, placeholder }: TagInputProps) {
  const [text, setText] = useState("");
  const inputId = useId();

  const addTags = (raw: string) => {
    const additions = raw
      .split(",")
      .map(normalizeTag)
      .filter((tag) => tag !== "" && !tags.includes(tag));
    const next = [...new Set([...tags, ...additions])];
    if (next.length !== tags.length) onChange(next);
    setText("");
  };

  const removeTag = (tag: string) => onChange(tags.filter((t) => t !== tag));

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter" || event.key === ",") {
      event.preventDefault();
      addTags(text);
    } else if (event.key === "Backspace" && text === "" && tags.length > 0) {
      onChange(tags.slice(0, -1));
    }
  };

  return (
    <div className="tag-input">
      <label htmlFor={inputId}>{label}</label>
      <div className="tag-field">
        <ul className="tags" aria-label={`${label} tags`}>
          {tags.map((tag) => (
            <li key={tag} className="tag">
              {tag}
              <button type="button" aria-label={`Remove ${tag}`} onClick={() => removeTag(tag)}>
                ×
              </button>
            </li>
          ))}
        </ul>
        <input
          id={inputId}
          type="text"
          value={text}
          placeholder={tags.length === 0 ? placeholder : undefined}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={handleKeyDown}
          onBlur={() => text.trim() && addTags(text)}
        />
      </div>
    </div>
  );
}

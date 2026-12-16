import { useId, useState, type ComponentProps } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Input } from "../ui/input";
import { Button } from "../ui/button";
import { Label } from "../ui/label";

export function PasswordInput({
  id,
  label,
  ...props
}: Omit<ComponentProps<typeof Input>, "type"> & { label?: string }) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const [visible, setVisible] = useState(false);
  const fieldName = props.name === "confirm" ? "confirm password" : "password";
  const Icon = visible ? EyeOff : Eye;
  return (
    <div className="auth-password-field">
      {label && <Label htmlFor={inputId}>{label}</Label>}
      <div className="auth-password-input">
        <Input {...props} id={inputId} type={visible ? "text" : "password"} />
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="auth-password-toggle"
          aria-label={`${visible ? "Hide" : "Show"} ${fieldName}`}
          aria-controls={inputId}
          aria-pressed={visible}
          disabled={props.disabled}
          // Keep focus (and the caret) in the field when the eye is pressed.
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => setVisible((value) => !value)}
        >
          <Icon size={18} aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
}

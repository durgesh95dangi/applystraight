import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { SelectField, SelectOption } from "@/components/ui/select-field";
import {
  scheduleFrequencies,
  scheduleFrequencyLabels,
  type CompanyScheduleInput,
  type ScheduleFrequency,
} from "../../shared/sync";

const presets: Record<string, string[]> = {
  "1": ["09:00"],
  "2": ["09:00", "21:00"],
  "3": ["09:00", "13:00", "17:00"],
};
export function CompanyScheduleFields({
  value,
  onChange,
  disabled = false,
}: {
  value: CompanyScheduleInput;
  onChange: (value: CompanyScheduleInput) => void;
  disabled?: boolean;
}) {
  return (
    <div className="company-schedule-fields">
      <Label className="company-sync-enable">
        <Checkbox
          checked={value.enabled}
          disabled={disabled}
          onCheckedChange={(enabled) =>
            onChange({ ...value, enabled: enabled === true })
          }
        />
        Enable recurring synchronization for this company
      </Label>
      <div className="company-sync-fields">
        <Label>
          Frequency
          <SelectField
            value={value.frequency ?? "auto"}
            disabled={disabled}
            onValueChange={(frequency) =>
              onChange({
                ...value,
                frequency: frequency as ScheduleFrequency,
              })
            }
          >
            {scheduleFrequencies.map((key) => (
              <SelectOption key={key} value={key}>
                {scheduleFrequencyLabels[key]}
              </SelectOption>
            ))}
          </SelectField>
        </Label>
      </div>
      {(value.frequency ?? "auto") === "fixed" && (
        <div className="company-sync-fields">
          <Label>
            Runs per day
            <SelectField
              value={String(value.daily_times.length)}
              disabled={disabled}
              onValueChange={(count) =>
                onChange({ ...value, daily_times: [...presets[count]] })
              }
            >
              <SelectOption value="1">Once daily</SelectOption>
              <SelectOption value="2">Twice daily</SelectOption>
              <SelectOption value="3">Three times daily</SelectOption>
            </SelectField>
          </Label>
          <Label>
            Schedule timezone
            <SelectField
              value={value.timezone}
              disabled={disabled}
              onValueChange={(timezone) => onChange({ ...value, timezone })}
            >
              {[
                ...new Set([
                  "Asia/Kolkata",
                  "UTC",
                  "America/New_York",
                  "Europe/London",
                  value.timezone,
                ]),
              ].map((zone) => (
                <SelectOption key={zone} value={zone}>
                  {zone === "Asia/Kolkata"
                    ? "India Standard Time (Asia/Kolkata)"
                    : zone}
                </SelectOption>
              ))}
            </SelectField>
          </Label>
          {value.daily_times.map((time, index) => (
            <Label key={index}>
              Run {index + 1} time
              <Input
                type="time"
                required
                disabled={disabled}
                value={time}
                onChange={(event) =>
                  onChange({
                    ...value,
                    daily_times: value.daily_times.map((previous, i) =>
                      i === index ? event.target.value : previous,
                    ),
                  })
                }
              />
            </Label>
          ))}
        </div>
      )}
    </div>
  );
}

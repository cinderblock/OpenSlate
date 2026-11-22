import type { DisagreeMode } from "../lib/collate";
import { useDisagreeMode } from "../lib/myVote";
import { Radio, RadioGroup } from "./ui/Radio";

/**
 * Where a source you disagree with counts in a two-way race. On the Settings
 * page and beside the "Disagree with" list on Sources; both read one store.
 */
export function DisagreeModeSetting() {
  const [mode, setMode] = useDisagreeMode();
  return (
    <div className="disagree-mode">
      <RadioGroup
        label="In two-way races, count endorsers you disagree with:"
        value={mode}
        onChange={(next) => setMode(next as DisagreeMode)}
      >
        <Radio value="choice" variant="card">
          <span>
            <strong>Against their pick</strong>
            <span className="hint ui-option-note">If they back No, No gets 1 against.</span>
          </span>
        </Radio>
        <Radio value="side" variant="card">
          <span>
            <strong>For the other side</strong>
            <span className="hint ui-option-note">If they back No, Yes gets 1 for.</span>
          </span>
        </Radio>
      </RadioGroup>
      <p className="hint">
        Applies to Yes/No measures and two-candidate races. In races with three or more candidates,
        disagreed endorsers always count against their pick.
      </p>
    </div>
  );
}

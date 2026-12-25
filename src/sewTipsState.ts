/** The issue list's buttons call these with a row's key. app.js runs them: Fix tip applies the tip's edit, Ignore hides it for the object. */
export const sewTipActions: {fix: (key: string) => void; ignore: (key: string) => void} = {
  fix() {},
  ignore() {},
};

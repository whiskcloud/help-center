export const targetOf = (target) => {
  const m = /^([a-z0-9][a-z0-9-]*)\/([a-z0-9][a-z0-9-]*)$/.exec(target);
  if (m) return { org: m[1], app: m[2] };
  const problem = target
    ? `WHISK_DEMO_APP is "${target}", which is not <org>/<app>. Set it like WHISK_DEMO_APP=examples/help.`
    : "WHISK_DEMO_APP is not set. Set it to the demo app as <org>/<app>, like WHISK_DEMO_APP=examples/help npm run deploy:demo.";
  return { problem };
};

export const deployedFiles = (listed) => listed.split("\0").filter((f) => f && !f.startsWith(".whisk/"));

export const replacedEntries = (entries) => entries.filter((f) => f !== ".git" && f !== ".whisk");

export const manifestFor = (manifest, app) => manifest.replace(/^name: .*$/m, `name: ${app}`);

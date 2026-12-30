# Getting Started with Core

> Try the Native Federation v5 preview — build a small remote with the esbuild adapter and load it in a plain HTML page.

You need Node 22 or newer. On Angular? No v5 adapter for it is published yet, so keep using [v4](/docs/v4/angular-adapter/).

## <a id="install"></a> 1. Create the project

```bash
mkdir try-v5
cd try-v5
npm init -y
npm pkg set type=module
npm i rxjs
npm i -D -E @softarc/native-federation@5.0.0-next.7 @softarc/native-federation-esbuild@5.0.0-next.0
```

Add a `tsconfig.json`:

```json
{ "compilerOptions": { "strict": true } }
```

## <a id="remote"></a> 2. Write a remote

A remote exposes files that a host can load. This one shows a clock:

```ts
// mfe1/component.ts
import { interval } from 'rxjs';

class Mfe1Clock extends HTMLElement {
  connectedCallback() {
    interval(1000).subscribe(() => {
      this.textContent = `Hello from mfe1, it is ${new Date().toLocaleTimeString()}`;
    });
  }
}

customElements.define('mfe1-clock', Mfe1Clock);
```

Its config says what to expose and what to share. Paths are relative to the project folder:

```js
// mfe1/federation.config.mjs
import { withNativeFederation, fromPackageJson } from '@softarc/native-federation/config';

export default withNativeFederation({
  name: 'mfe1',
  exposes: { './component': './mfe1/component.ts' },
  shared: fromPackageJson('package.json'),
});
```

## <a id="build-script"></a> 3. Build it

```js
// build.mjs
import { runEsBuildBuilder } from '@softarc/native-federation-esbuild';

const project = process.argv[2];

const federation = await runEsBuildBuilder(`${project}/federation.config.mjs`, {
  outputPath: `dist/${project}`,
});
await federation.close();
```

```bash
node build.mjs mfe1
```

`dist/mfe1` now holds the exposed module, rxjs as a file of its own, and the `remoteEntry.json` that tells a host about both.

## <a id="host"></a> 4. Load it in a page

The host needs no build. It lists its remotes and loads the [Orchestrator](../orchestrator/getting-started.md):

```html
<!-- index.html -->
<!DOCTYPE html>
<html>
  <body>
    <mfe1-clock></mfe1-clock>

    <script type="application/json" id="mfe-manifest">
      { "mfe1": "./dist/mfe1/remoteEntry.json" }
    </script>
    <script>
      window.addEventListener('mfe-loader-available', e => {
        e.detail.loadRemoteModule('mfe1', './component');
      });
    </script>
    <!-- Keep this one last -->
    <script src="https://unpkg.com/@softarc/native-federation-orchestrator@5.0.0-next.4/quickstart.mjs"></script>
  </body>
</html>
```

```bash
npx esbuild --servedir=. --serve=localhost:3000
```

Open `http://localhost:3000`: after a second, the clock runs.

**See sharing at work:** copy `mfe1` to `mfe2`, rename everything in it, build it, and add it to the page in the same three places. Both clocks run, and the network tab shows that rxjs is loaded once.

## Next steps

- [Sharing Dependencies](sharing.md) — choose what to share. Using React? Read [Keeping framework packages whole](publishing.md#keeping-packages-whole) first.
- [Adapter options](https://github.com/native-federation/esbuild-adapter/tree/v5.0.0-next.0#readme) — watch mode, your tsconfig and esbuild plugins.
- [A host with its own bundle](build-process.md#own-build) — when the host is an app with a `main.ts`.
- [Migration from v4](../migration.md) — move an existing project.

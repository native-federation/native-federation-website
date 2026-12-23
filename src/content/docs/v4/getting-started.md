# Getting Started — Overview

Native Federation is a set of tools to build decentralized micro frontends architectures. It consists of two components — a **builder** for the remotes (micro frontends), and a **runtime** for the shell/host.

The builder itself splits in two: a [Core](core/index.md) that does the heavy lifting, and a bundler-specific [Adapter](adapters/index.md) (Angular, esbuild, …) that wires the Core into your build pipeline. On the host side that runtime is the [Orchestrator](orchestrator/index.md), with semver-aware version resolution and cross-reload caching; the classic [Runtime](runtime/index.md) it replaces is deprecated and end-of-life.

To help you find the right information, we broke the information up into sections: "Getting started" gives you an overview of how the components work together, the "orchestrator" part shows you how you can hook native-federation into your (existing) application. The "core" part covers the `federation.config` file: what your app exposes and which dependencies it shares. The adapters are for your specific setup. We provide first-class support for Angular but we're also providing some options for your favorite framework/setup. The lightweight "esbuild" adapter is your general jack-of-all-trades that will work with most frameworks, but if you need more customizability, BYOA! (build your own adapter). The "contributors" part explains how to do that and how the core builder works inside; you don't need it to build an application.

## Build a remote

- [esbuild Adapter — Getting Started](adapters/esbuild/getting-started.md) — install the esbuild adapter and build your first React remote end-to-end. _v4._
- [Angular Adapter — Getting Started](angular-adapter/getting-started.md) — scaffold a host and a remote with `ng add` in minutes. _v4._

No adapter for your setup? [Core — Getting Started](core/getting-started.md) shows how to call the core builder from your own build script.

## Load remotes on a host at runtime

- [Orchestrator — Getting Started](orchestrator/getting-started.md) — the drop-in quickstart bundle, the event registry, and writing your own `initFederation` script. _v3 & v4._
- [Angular Adapter — Runtime](angular-adapter/runtime.md) — the Angular bootstrap split, threading the loader through DI, and dynamic remotes. _v4 (v3 on its [own page](/docs/v3/angular-adapter/runtime/))._

## Communicate between micro frontends

- [Communication — Getting Started](communication/getting-started.md) — a page-wide channel bus that late listeners and every bundled copy share; replaces the orchestrator's event registry. _v4._

## New to Native Federation?

If you've landed here without context, start with the conceptual pages first:

- [Architecture Overview](architecture.md) — how Core, Adapters, Runtime and Orchestrator fit together.
- [The Mental Model](mental-model.md) — hosts, remotes, shared dependencies, and version handling.
- [Terminology](terminology.md) — the vocabulary used across the docs.
- [v3 vs v4](v3-vs-v4.md) — when to use which, and what changed.

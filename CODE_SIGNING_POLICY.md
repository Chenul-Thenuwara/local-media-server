# Code signing policy

## Current status

**Cineora's releases are not code-signed yet**, up to and including v1.0.0. Windows shows
"Unknown publisher" for them. Each release lists the installer's SHA-256 checksum so you can
check your download.

The project intends to apply to the [SignPath Foundation](https://signpath.org/), which signs
open source projects for free. If it is accepted, this section will change to:

> Free code signing provided by [SignPath.io](https://about.signpath.io/), certificate by
> [SignPath Foundation](https://signpath.org/)

## Team roles

| Role | Who |
|---|---|
| Committers and reviewers | [Chenul Dulmika Thenuwara](https://github.com/Chenul-Thenuwara) |
| Approvers | [Chenul Dulmika Thenuwara](https://github.com/Chenul-Thenuwara) |

Changes from anyone else are reviewed by a committer before they are merged. An approver
approves every signing request by hand.

## What gets signed

- Only Cineora's own program and installer, built from this repository by the
  [Windows installer workflow](.github/workflows/windows-installer.yml).
- Third-party programs shipped inside the installer, such as FFmpeg, are not signed as ours.
  See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## Privacy

See the [privacy policy](PRIVACY.md) for what the app stores and sends.

## Reporting a problem

If a Cineora download looks tampered with or suspicious, report it at
<https://github.com/Chenul-Thenuwara/local-media-server/issues>.

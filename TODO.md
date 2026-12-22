# To do

## Before the talk

- [ ] `cdktn.io/labs/bridge` returned 404 on 22 December 2026: the page links to it twice.
- [ ] Rehearse with many real phones, on the venue's network if possible.
- [ ] Drop `noIndex` in `app.ts` when search engines may find the page.
- [ ] Move the state off the laptop, run `destroy.sh` on a copy, try OpenTofu.

## Bridge

- [ ] `awscdk-backend` and `awscdk-engine`: agree on the folder of another stack's local state (id or stack name).
- [ ] `awscdk-backend`: name the hosted Terraform stack so that it cannot clash with a construct of the app.
- [ ] `cdktn-awscc`: `awscc_cloudfront_distribution` shows a change on every plan (list order, legacy TTL defaults).
- [ ] cdk-terrain: a way to generate bindings for only some resources of a provider.

## Live room

- [x] One send every 1.5 seconds per phone, on the server, by an id for each phone.
- [x] Sends reach the screens in small batches; 50 requests a second for all rooms together, bursts of 300.
- [x] One conductor per room, and only the room can call it. When it is free again it takes the latest send.
- [ ] A limit for a single room, if more than one is ever used at the same time.

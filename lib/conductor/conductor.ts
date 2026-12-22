/** What the live room needs from whoever writes its remarks. Where that runs is up to the implementation. */
export interface IConductor {
  /** Answers `POST` with a choice as the body and the key as a bearer token, by `{ "text": "..." }`. Absent: the room uses written lines. */
  readonly url?: string;
}

export interface ConductorProps {
  /** Prefix of every name this creates. */
  readonly name: string;
  /** Only callers that know this get an answer. A Terraform value. */
  readonly key: string;
}

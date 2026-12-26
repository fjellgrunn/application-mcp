import { reference } from "./exact.js";
import type { Shard } from "@fjell/sync";
import { z } from "zod";
import { type Row, type Grant, type Question } from "./provider.js";
export declare const label: z.ZodEnum<{
    "readiness-timeout": "readiness-timeout";
    "unexpected-order": "unexpected-order";
    undetermined: "undetermined";
}>;
export declare const selection: z.ZodObject<{
    shard: z.ZodEnum<{
        mac: "mac";
        linux: "linux";
        win: "win";
    }>;
    id: z.ZodInt;
    rev: z.ZodInt;
}, z.core.$strict>;
export type Proof = z.infer<typeof selection> & {
    reference: string;
};
export type Suggestion = Proof & {
    label: z.infer<typeof label>;
    review: "suggested" | "owner-approved" | "owner-rejected";
    idempotencyKey: string;
};
type Reading = ReturnType<typeof reference> & {
    revisions: Partial<Question["required"]>;
} & {
    suggestions?: Suggestion[];
};
type Change = {
    id: string;
    kind: "snapshot" | "changed" | "withdrawn";
    reading: Reading;
};
interface Watch {
    q: Question;
    reading: Reading;
    events: Change[];
}
export interface State {
    rows: Row[];
    suggestions: Suggestion[];
    proofs: (Proof & {
        disputed: boolean;
    })[];
    watches: Watch[];
    closed: boolean;
}
export declare function witness(s: State, p: Proof): boolean;
export declare function read(state: State, q: Question): Reading;
export declare function poll(s: State, q: Question, cursor?: string): {
    status: string;
    cursor: string;
    reading: Reading;
    events?: never;
    more?: never;
} | {
    status: string;
    events: Change[];
    cursor: string | undefined;
    more: boolean;
    reading?: never;
};
/** Exact context is part of the primary key. Never store record text,
 * transport addresses or model credentials here. */
export declare class Journal {
    #private;
    constructor(path?: string);
    close(): void;
    listen(fn: (key: string, q: Question[]) => void): () => boolean;
    transaction<T>(g: Grant, fn: (s: State) => T): T;
    usable(g: Grant): boolean;
    cursor(g: Grant, detail: boolean): string | undefined;
    /** Trusted host only. Export the already sampled record, never log text. */
    recorded(g: Grant): {
        context: {
            view: string;
            scope: import("@fjell/read-provider").Scope;
            namespace: string;
            subject: string;
            expires: number;
            model: string;
            prompt: string;
        };
        records: Suggestion[];
        disputes: {
            shard: "mac" | "linux" | "win";
            id: number;
            rev: number;
        }[];
    };
    /** Require a live host-verified grant for this exact recording authority.
     * The verifier checks the authenticated origin, evidence references and
     * owner approval if present. It must never trust peer-supplied roles. */
    applyRecorded(g: Grant, packet: unknown, verify: (copy: ReturnType<Journal["recorded"]>) => boolean): void;
    receive(g: Grant, rows: unknown[]): void;
    revoke(g: Grant): void;
    reject(g: Grant, id: string): Suggestion;
    approve(g: Grant, id: string): Suggestion;
}
export declare function sourceKey(g: Grant, shard: Shard, id: number): {
    kt: string;
    pk: number;
    loc: {
        kt: string;
        lk: string | number;
    }[];
};
export {};

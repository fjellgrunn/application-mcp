import { snapshot, type Shard, type Cut } from "@fjell/sync";
import { z } from "zod";
export declare const view = "failed-tests/1";
export declare const version: z.ZodInt;
export declare const owner: z.ZodEnum<{
    mac: "mac";
    linux: "linux";
    win: "win";
}>;
export declare const cut: z.ZodObject<{
    linux: z.ZodInt;
    mac: z.ZodInt;
    win: z.ZodInt;
}, z.core.$strict>;
export declare const question: z.ZodObject<{
    required: z.ZodObject<{
        linux: z.ZodInt;
        mac: z.ZodInt;
        win: z.ZodInt;
    }, z.core.$strict>;
    detail: z.ZodBoolean;
}, z.core.$strict>;
export type Question = z.infer<typeof question>;
/** This object is supplied by the host, never by a tool argument. A grant
 * covers the entire fixed three-owner view or none of it. */
export declare const grant: z.ZodObject<{
    principal: z.ZodString;
    scope: z.ZodString;
    schema: z.ZodEnum<{
        "ci/1": "ci/1";
        "test/1": "test/1";
    }>;
    parents: z.ZodArray<z.ZodObject<{
        kt: z.ZodString;
        pk: z.ZodUnion<readonly [z.ZodInt, z.ZodString]>;
    }, z.core.$strict>>;
    policy: z.ZodString;
    epoch: z.ZodString;
    expires: z.ZodInt;
    access: z.ZodEnum<{
        count: "count";
        identity: "identity";
        evidence: "evidence";
    }>;
    model: z.ZodString;
    prompt: z.ZodString;
}, z.core.$strict>;
export type Grant = z.infer<typeof grant>;
export declare function binding(g: Grant): {
    principal: string;
    scope: string;
    schema: "ci/1" | "test/1";
    parents: {
        kt: string;
        pk: string | number;
    }[];
    policy: string;
    epoch: string;
    expires: number;
    access: "count" | "identity" | "evidence";
    model: string;
    prompt: string;
    view: string;
    build: number;
    filter: string;
    order: string;
};
export type Claim = ReturnType<typeof snapshot>;
declare const tombstone: z.ZodObject<{
    view: z.ZodLiteral<"failed-tests/1">;
    build: z.ZodLiteral<84>;
    shard: z.ZodEnum<{
        mac: "mac";
        linux: "linux";
        win: "win";
    }>;
    rev: z.ZodInt;
    deleted: z.ZodLiteral<true>;
}, z.core.$strict>;
declare const dispute: z.ZodObject<{
    view: z.ZodLiteral<"failed-tests/1">;
    build: z.ZodLiteral<84>;
    shard: z.ZodEnum<{
        mac: "mac";
        linux: "linux";
        win: "win";
    }>;
    rev: z.ZodInt;
    disputed: z.ZodLiteral<true>;
}, z.core.$strict>;
type Marker = z.infer<typeof tombstone> | z.infer<typeof dispute>;
export type Row = Claim | Marker;
export interface Source {
    pull(scope: string, required: Cut, detail: boolean, missing: Shard[]): unknown[];
    excerpt(shard: Shard, id: number, rev: number): {
        reference: string;
        text: string;
    } | null;
}
export declare const evidence: z.ZodObject<{
    reference: z.ZodString;
    text: z.ZodString;
}, z.core.$strict>;
export declare function merge(previous: Row[], received: unknown[]): Row[];
export declare function supports(rows: Row[], shard: Shard, id: number, rev: number): boolean;
export declare const initial: Claim[];
export declare const target: Readonly<{
    linux: 2;
    mac: 2;
    win: 1;
}>;
export declare const synthetic: Grant;
export declare class Reference implements Source {
    pull(scope: string, _required: Cut, detail: boolean, missing?: readonly Shard[]): {
        ids?: number[] | never[];
        view: string;
        build: number;
        shard: "mac" | "linux" | "win";
        rev: 2 | 1;
        failed: number;
        total: number;
    }[];
    excerpt(shard: Shard, id: number, rev: number): {
        reference: string;
        text: string;
    } | null;
}
export {};

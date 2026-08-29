import { z } from "zod";
export const signupSchema=z.object({name:z.string().trim().min(2).max(80),email:z.string().trim().toLowerCase().email().max(160),password:z.string().min(8).max(128).regex(/[A-Za-z]/).regex(/[0-9]/)});
export const loginSchema=z.object({email:z.string().trim().toLowerCase().email(),password:z.string().min(1).max(128)});
export const progressSchema=z.object({courseSlug:z.string().min(2).max(100),lessonId:z.string().min(1).max(100),duration:z.number().positive().max(86400),ranges:z.array(z.tuple([z.number().nonnegative(),z.number().nonnegative()])).max(500)});

export function mergeRanges(ranges:[number,number][],duration:number){const cleaned=ranges.map(([a,b])=>[Math.max(0,Math.min(a,duration)),Math.max(0,Math.min(b,duration))] as [number,number]).filter(([a,b])=>b>a&&b-a<=120).sort((a,b)=>a[0]-b[0]);const merged:[number,number][]=[];for(const range of cleaned){const last=merged.at(-1);if(last&&range[0]<=last[1]+1)last[1]=Math.max(last[1],range[1]);else merged.push([...range]);}return merged;}

import { Zip, ZipPassThrough } from "fflate";

export interface EpassZipEntry {
  filename: string;
  data: Uint8Array;
}

export function streamEpassZip(entries: AsyncIterable<EpassZipEntry>): ReadableStream<Uint8Array> {
  let archive: Zip | undefined;
  let cancelled = false;

  return new ReadableStream<Uint8Array>({
    start(controller) {
      archive = new Zip((error, chunk, final) => {
        if (cancelled) return;
        if (error) { controller.error(error); return; }
        if (chunk.length) controller.enqueue(chunk);
        if (final) controller.close();
      });

      void (async () => {
        for await (const entry of entries) {
          if (cancelled) return;
          const file = new ZipPassThrough(entry.filename);
          archive!.add(file);
          file.push(entry.data, true);
        }
        if (!cancelled) archive!.end();
      })().catch((error: unknown) => {
        if (cancelled) return;
        archive?.terminate();
        controller.error(error);
      });
    },
    cancel() {
      cancelled = true;
      archive?.terminate();
    },
  });
}

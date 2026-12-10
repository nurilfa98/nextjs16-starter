// Kartu "Riwayat" di halaman detail data: kapan dibuat/diubah dan oleh siapa. Nama
// pengguna nonaktif diberi tanda (<UserName>). Server Component (lib/dates hanya
// untuk server). Data pelaku dari actorDisplay() (lib/actor.ts).
//
//   <RecordHistory record={product} />
//
// Tahap lain (difinalkan, dibatalkan) ditambahkan sebagai <DetailItem> + <ActorTime> di dalamnya.

import type { ReactNode } from "react";
import { DetailItem, DetailList } from "@/components/detail-list";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { UserName } from "@/components/user-name";
import type { ActorName } from "@/lib/actor";
import { formatDateTime } from "@/lib/dates";

type HistoryRecord = {
  createdAt: Date;
  updatedAt: Date;
  createdByName: ActorName | null;
  updatedByName: ActorName | null;
};

export function RecordHistory({ record, children }: { record: HistoryRecord; children?: ReactNode }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Riwayat</CardTitle>
      </CardHeader>
      <CardContent>
        <DetailList>
          <DetailItem label="Dibuat">
            <ActorTime at={record.createdAt} actor={record.createdByName} />
          </DetailItem>
          <DetailItem label="Terakhir diubah">
            <ActorTime at={record.updatedAt} actor={record.updatedByName} />
          </DetailItem>
          {children}
        </DetailList>
      </CardContent>
    </Card>
  );
}

export function ActorTime({ at, actor }: { at: Date; actor: ActorName | null }) {
  return (
    <span className="flex flex-wrap items-center gap-x-1">
      {formatDateTime(at)}
      {actor && (
        <>
          <span className="text-muted-foreground">oleh</span>
          <UserName name={actor.name} isActive={actor.isActive} />
        </>
      )}
    </span>
  );
}

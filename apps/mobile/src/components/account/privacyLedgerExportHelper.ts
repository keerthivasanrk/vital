import { Share } from "react-native";
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { type DpdpExportResponse, vitalClient } from "@/src/lib/api";

export async function shareDpdpExportArchive(exportJob: DpdpExportResponse): Promise<void> {
  const payload =
    exportJob.data ??
    (await vitalClient
      .downloadExportBundle(exportJob.export_job_id)
      .catch(() => ({ export_job_id: exportJob.export_job_id })));
  const serialized = JSON.stringify(payload, null, 2);
  const outFile = new File(Paths.cache, "vital-dpdp-export.json");
  outFile.create({ overwrite: true });
  await outFile.write(serialized);
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(outFile.uri, {
      mimeType: "application/json",
      dialogTitle: "Share VITAL DPDP Data Export",
    });
  } else {
    await Share.share({ message: serialized, title: "vital-dpdp-export.json" });
  }
}

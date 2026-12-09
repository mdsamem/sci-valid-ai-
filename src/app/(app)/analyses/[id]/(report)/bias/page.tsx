import { BiasTrafficLights } from "@/components/report/DetailSections";
import { requireAnalysis } from "../data";

export default async function BiasPage({ params }: { params: Promise<{ id: string }> }) {
  const a = await requireAnalysis(params);
  return <BiasTrafficLights items={a.bias} />;
}

import { createMemoryRepositories } from "@/server/repositories/memory";
import { repositoryContract } from "../contract/repositories";

repositoryContract("memoria", async () => createMemoryRepositories());

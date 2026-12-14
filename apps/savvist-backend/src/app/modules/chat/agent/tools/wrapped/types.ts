import { ReadTool } from '../read.tool';
import { WriteTool } from '../write.tool';
import { ProductSearchService } from '../product-search.service';
import { PriceLookupService } from '../price-lookup.service';
import { ResearchTools } from '../research.tools';
import { ProposalTools } from '../proposal.tools';

export interface WrappedServiceToolsDeps {
  readTool: ReadTool;
  writeTool?: WriteTool;
  productSearchService?: ProductSearchService;
  priceLookupService?: PriceLookupService;
  researchTools?: ResearchTools;
  proposalTools?: ProposalTools;
}

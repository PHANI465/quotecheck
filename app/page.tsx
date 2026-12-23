import { Workbench } from "./Workbench.tsx";
import { buildSamples } from "./samples.ts";
import { getStore } from "./store.ts";

// Quotes expire, so the samples are built for each visit.
export const dynamic = "force-dynamic";

export default function Page() {
  return (
    <>
      <div className="intro">
        <h1>Did the AI get the price right?</h1>
        <p>
          Shoppers now ask AI agents about cars, and agents sometimes get the numbers wrong. Pick an answer below. Each claim is compared with what the
          retailer&rsquo;s own tools returned.
        </p>
      </div>
      <Workbench samples={buildSamples(getStore())} />
      <div className="notes">
        <section>
          <h2>What counts as proof</h2>
          <p>
            Only a tool result for the same car and the same kind of number. A price the customer typed proves nothing. A payment must come with its APR,
            term and down payment. The check uses fixed rules and no AI, so the same answer always gets the same result.
          </p>
        </section>
        <section>
          <h2>What it can&rsquo;t check</h2>
          <p>
            Opinions, colors, features and claims like &ldquo;the cheapest one we have.&rdquo; Numbers it can&rsquo;t classify are marked as not checked,
            so you can see the gaps.
          </p>
        </section>
        <section>
          <h2>Connect your own agent</h2>
          <p>
            The inventory tools are an MCP server at <code>/api/mcp</code>. The same data is a GraphQL API at <a href="/api/graphql">/api/graphql</a>.
          </p>
        </section>
      </div>
    </>
  );
}

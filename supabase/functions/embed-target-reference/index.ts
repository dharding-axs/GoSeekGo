// @ts-ignore - `npm:` specifiers are valid in Supabase Edge (Deno) runtime.
import { createClient } from "npm:@supabase/supabase-js@2";

declare const Deno: {
  env: { get: (key: string) => string | undefined };
  serve: (handler: (req: Request) => Response | Promise<Response>) => void;
};

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const { target_id } = await req.json();
    if (!target_id) {
      return new Response(JSON.stringify({ error: "target_id is required" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
    );

    const { data: target, error } = await supabase
      .from("targets")
      .select("id, reference_image_url, reference_embedding")
      .eq("id", target_id)
      .single<{ id: string; reference_image_url: string | null; reference_embedding: number[] | null }>();

    if (error || !target) {
      return new Response(JSON.stringify({ error: "Target not found" }), {
        status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (!target.reference_image_url) {
      return new Response(JSON.stringify({ skipped: "no reference image" }), {
        status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (target.reference_embedding && target.reference_embedding.length > 0) {
      return new Response(JSON.stringify({ skipped: "already embedded" }), {
        status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { data: signedData } = await supabase.storage
      .from("target-reference-images")
      .createSignedUrl(target.reference_image_url, 300);

    if (!signedData?.signedUrl) {
      return new Response(JSON.stringify({ error: "Could not create signed URL" }), {
        status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const clipServiceUrl = Deno.env.get("CLIP_SERVICE_URL") ?? "";
    const clipServiceKey = Deno.env.get("CLIP_SERVICE_KEY") ?? "";

    const clipResponse = await fetch(`${clipServiceUrl}/embed`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Authorization": `Bearer ${clipServiceKey}` },
      body: JSON.stringify({ image_url: signedData.signedUrl }),
      signal: AbortSignal.timeout(55000),
    });

    if (!clipResponse.ok) {
      return new Response(JSON.stringify({ error: `CLIP error: ${clipResponse.status}` }), {
        status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { embedding } = await clipResponse.json() as { embedding: number[] };

    await supabase.from("targets").update({ reference_embedding: embedding }).eq("id", target.id);

    console.log(`Embedded reference image for target ${target_id} (${embedding.length} dims)`);

    return new Response(JSON.stringify({ success: true }), {
      status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error(`Error: ${err instanceof Error ? err.message : String(err)}`);
    return new Response(JSON.stringify({ error: "Unexpected error" }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});

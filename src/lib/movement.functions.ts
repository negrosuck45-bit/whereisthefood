import { createServerFn } from "@tanstack/react-start";
import { movementInputSchema, movementResultSchema } from "./movement-sharing";

export const analyzeMovement = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => movementInputSchema.parse(input))
  .handler(async ({ data }) => {
    const { streamResponse, GatewayError } = await import("@lovable.dev/ai-gateway");
    try {
      const stream = await streamResponse({
        model: "openai/gpt-6-astra",
        reasoning: { effort: "low" },
        instructions: "Classify recent GPS movement as walking, running, cycling, driving, stationary, or uncertain. These are speed, relative time, displacement and accuracy samples, not coordinates. Consider sustained speed, changes, stops and GPS accuracy. GPS cannot reliably distinguish running from slow cycling or a slow car. Use uncertain and low confidence when ambiguous; never assert certainty. Give one brief explanation. Return the required JSON.",
        input: JSON.stringify(data),
        text: { format: { type: "json_schema", name: "movement", strict: true, schema: {
          type: "object", additionalProperties: false,
          properties: { activity: { type: "string", enum: ["walking", "running", "cycling", "driving", "stationary", "uncertain"] }, confidence: { type: "string", enum: ["low", "medium", "high"] }, reason: { type: "string" } },
          required: ["activity", "confidence", "reason"],
        } } },
      });
      let text = ""; let completed = false; let failed = false;
      for await (const event of stream) {
        if (event.type === "response.output_text.delta") text += event.delta;
        if (event.type === "response.completed") completed = true;
        if (event.type === "response.incomplete" || event.type === "response.refusal.done") failed = true;
      }
      if (!completed || failed) return { result: null, error: "AI couldn't identify this movement. Your GPS estimate is still available." };
      return { result: movementResultSchema.parse(JSON.parse(text)), error: null };
    } catch (error) {
      if (error instanceof GatewayError) {
        console.error("Movement analysis", { code: error.code, ids: error.ids, outcome: error.outcome });
        return { result: null, error: error.httpStatus === 402 ? "AI credits are unavailable. GPS detection is still working." : "AI analysis is unavailable. No automatic retry was made; your GPS estimate is still available." };
      }
      console.error("Movement analysis response failed");
      return { result: null, error: "Couldn't read the movement result. Your GPS estimate is still available." };
    }
  });
export const mockResponse = {
  disease: "Tomato_Early_blight",
  display_name: "Tomato Early Blight",
  confidence: 87.3,
  status: "confident",
  top_predictions: [],
  guidance: {
    symptoms: ["Dark concentric rings on older leaves"],
    treatment: ["Remove infected leaves", "Apply copper-based fungicide"],
    prevention: ["Water at the base of the plant", "Rotate crops yearly"],
  },
  demo: true,
  source: "demo",
  guidance_available: true,
  guidance_message: null,
};

export const mockUncertainResponse = {
  disease: "Tomato_Early_blight",
  display_name: "Tomato Early Blight",
  confidence: 41.2,
  status: "uncertain",
  top_predictions: [],
  guidance: {
    symptoms: [],
    treatment: [],
    prevention: [],
  },
  demo: true,
  source: "demo",
  guidance_available: true,
  guidance_message: null,
};

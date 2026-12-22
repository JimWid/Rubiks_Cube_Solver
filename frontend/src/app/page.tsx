import Yolo from "../components/Yolo";
import SolvePlayback from "../components/SolvePlayback";

export default function Home() {
  return (
    <>
      <main className="font-mono flex flex-col justify-center items-center w-screen">
        <h1 className="m-5 text-xl font-bold">Rubik's Cube Detector & Solver</h1>
        <Yolo />

        <section className="mt-10 grid w-full items-stretch gap-6 text-sm md:grid-cols-2">
          <div className="h-full rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <h2 className="mb-2 text-sm font-bold text-gray-900">
                  Cube Orientation
                </h2>
                <ul className="list-disc space-y-0.5 pl-4 text-xs text-gray-700">
                  <li>White: Up (U)</li>
                  <li>Green: Front (F)</li>
                  <li>Red: Right (R)</li>
                  <li>Blue: Back (B)</li>
                  <li>Yellow: Down (D)</li>
                  <li>Orange: Left (L)</li>
                </ul>
              </div>

              <div>
                <h2 className="mb-2 text-sm font-bold text-gray-900">
                  Recommended Scan Order
                </h2>
                <ol className="list-decimal space-y-0.5 pl-4 text-xs text-gray-700">
                  <li>Have Green on front and tilt up to scan White (U).</li>
                  <li>Bring down to Green and turn right to scan Red (R).</li>
                  <li>Turn right again to scan Blue (B).</li>
                  <li>Turn right again to scan Orange (L).</li>
                  <li>Turn right again to scan Green (F).</li>
                  <li>Tilt down to scan Yellow (D).</li>
                </ol>
              </div>
            </div>
          </div>

          <SolvePlayback />
        </section>

        <footer className="mt-50 text-gray-500">
          Created By @JimWid / Widmark La Rosa
        </footer>
      </main>
    </>
  );
}

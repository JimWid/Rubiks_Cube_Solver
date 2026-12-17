import Yolo from "../components/Yolo";

export default function Home() {
  return (
    <>
      <main className="font-mono flex flex-col justify-center items-center w-screen">
        <h1 className="m-5 text-xl font-bold">Rubik's Cube Detector + Solver</h1>
        <Yolo />

        <section className="mt-10 grid w-full gap-4 px-6 text-sm text-gray-700 md:grid-cols-3">
          <div className="rounded-xl border border-gray-200 p-4">
            <h2 className="mb-2 font-bold text-gray-900">
              1. Cube Orientation
            </h2>
            <p className="mb-2">
              Hold and scan the cube using the standard color scheme:
            </p>
            <ul className="list-disc space-y-1 pl-5">
              <li>White: Up (U)</li>
              <li>Green: Front (F)</li>
              <li>Red: Right (R)</li>
              <li>Blue: Back (B)</li>
              <li>Yellow: Down (D)</li>
              <li>Orange: Left (L)</li>
            </ul>
          </div>

          <div className="rounded-xl border border-gray-200 p-4">
            <h2 className="mb-2 font-bold text-gray-900">
              2. Recommended Scan Order
            </h2>
            <p className="mb-2">
              Start with Green facing the camera, then follow these steps:
            </p>
            <ol className="list-decimal space-y-1 pl-5">
              <li>Tilt the cube down to scan White (U).</li>
              <li>Bring the cube back up so Green faces the camera again.</li>
              <li>Turn the cube right to scan Red (R).</li>
              <li>Turn right again to scan Blue (B).</li>
              <li>Turn right again to scan Orange (L).</li>
              <li>Turn right once more to scan Green (F).</li>
              <li>Keep Green in front, then tilt up to scan Yellow (D).</li>
            </ol>
          </div>

          <div className="rounded-xl border border-gray-200 p-4">
            <h2 className="mb-2 font-bold text-gray-900">
              3. Tips for Best Accuracy
            </h2>
            <ul className="list-disc space-y-1 pl-5">
              <li>
                Use good lighting and avoid shadows or glare on the stickers.
              </li>
              <li>
                Use a plain background that contrasts with the cube.
              </li>
              <li>
                Present the cube clearly; avoid extreme close-ups, far
                distances, or unusual angles.
              </li>
              <li>
                Keep each face flat and steady in the camera view while
                capturing.
              </li>
              <li>
                Orange can be confused with red in poor lighting, so check the
                recognized colors before storing a face.
              </li>
              <li>
                If the solver rejects the cube, rescan the faces while keeping
                the same orientation and order.
              </li>
            </ul>
          </div>
        </section>

        <footer className="mt-50 text-gray-500">
          Created By @JimWid
        </footer>
      </main>
    </>
  );
}

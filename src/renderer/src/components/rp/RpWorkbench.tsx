import Sidebar from './Sidebar'
import TopBar from './TopBar'
import Conversation from './Conversation'
import Composer from './Composer'

function RpWorkbench(): React.JSX.Element {
  return (
    <div className="rp-app">
      <Sidebar />
      <main className="rp-main">
        <TopBar />
        <Conversation />
        <Composer />
      </main>
    </div>
  )
}

export default RpWorkbench

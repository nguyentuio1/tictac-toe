import React from 'react'

function square( { value, onClick } ) {
  return (
    <button onClick={onClick} className='Square'>{value}</button>
  )
}

export default square